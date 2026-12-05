import ExcelJS from "exceljs";
import iconv from "iconv-lite";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../lib/defaults";
import { buildConfigWorkbook } from "../lib/export";
import { creatorsFromRecords, parseConfigFile, parseDurationSec, parseLooseNumber, parsePoolFile, parseShare } from "../lib/parse";
import { screenCreators } from "../lib/screen";
import { UNVERIFIED_LABEL } from "../lib/types";

async function workbookBuffer(build: (workbook: ExcelJS.Workbook) => void): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  build(workbook);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe("spreadsheet parsing", () => {
  it("parses loose numbers, percents and durations", () => {
    expect(parseLooseNumber("12.5万")).toBe(125000);
    expect(parseLooseNumber("1,234")).toBe(1234);
    expect(parseShare("35%")).toBeCloseTo(0.35);
    expect(parseShare(0.35)).toBeCloseTo(0.35);
    expect(parseShare(35)).toBeCloseTo(0.35);
    expect(parseDurationSec("1分05秒")).toBe(65);
    expect(parseDurationSec("00:35")).toBe(35);
  });

  it("reads alias columns from xlsx and csv, and labels public rows", async () => {
    const xlsx = await workbookBuffer((workbook) => {
      const sheet = workbook.addWorksheet("达人");
      sheet.addRow(["达人昵称", "粉丝数", "均赞", "垂类", "口播比例", "平均时长", "是否有报价", "报价金额", "数据来源", "备注"]);
      sheet.addRow(["林夏与周野", "12.5万", "1,234", "情侣双人、探店", "35%", "1分05秒", "有", 8000, "巨量星图", "样例"]);
      sheet.addRow(["街头小周", 33000, 2100, "探店", "0.5", 42, "无", "", "公开渠道", "主页"]);
      sheet.addRow(["", 100, 100, "探店", "50%", 30, "有", 1000, "巨量星图", "空昵称"]);
    });
    const parsed = await parsePoolFile(xlsx, "星图导出.xlsx", "xingtu");
    expect(parsed.creators).toHaveLength(2);
    expect(parsed.warnings.join("")).toContain("跳过 1 行");
    const first = parsed.creators[0];
    expect(first?.nickname).toBe("林夏与周野");
    expect(first?.followers).toBe(125000);
    expect(first?.avgLikes).toBe(1234);
    expect(first?.accountTypes).toEqual(["情侣双人", "探店"]);
    expect(first?.oralShare).toBeCloseTo(0.35);
    expect(first?.medianDurationSec).toBe(65);
    expect(first?.hasQuote).toBe(true);
    expect(first?.quoteAmount).toBe(8000);
    expect(first?.source).toBe("xingtu");
    expect(parsed.creators[1]?.source).toBe("public");

    const csv = "昵称,粉丝,类型,数据来源\n阿树,8万,探店,抖音主页检索未核验\n";
    const fromCsv = await parsePoolFile(Buffer.from(csv, "utf8"), "候选.csv", "xingtu");
    expect(fromCsv.creators[0]?.followers).toBe(80000);
    expect(fromCsv.creators[0]?.source).toBe("public");

    const gbk = iconv.encode("达人昵称,粉丝数,内容类型\n南风,2万,口播测评\n", "gbk");
    const fromGbk = await parsePoolFile(gbk, "gbk.csv", "open");
    expect(fromGbk.creators[0]?.nickname).toBe("南风");
    expect(fromGbk.creators[0]?.followers).toBe(20000);
    expect(fromGbk.creators[0]?.source).toBe("public");
  });

  it("defaults a missing source column from the import mode", () => {
    const rows = [{ 昵称: "无名来源", 粉丝量: 10000, 平均点赞: 2000 }];
    expect(creatorsFromRecords(rows, "xingtu").creators[0]?.source).toBe("xingtu");
    expect(creatorsFromRecords(rows, "open").creators[0]?.source).toBe("public");
    const labeled = creatorsFromRecords([{ 昵称: "公开", 粉丝量: 10000, 数据来源: "未核验，需回星图二次确认" }], "xingtu");
    expect(labeled.creators[0]?.source).toBe("public");
  });

  it("applies an edited config workbook without code changes", async () => {
    const edited = defaultConfig();
    edited.avgLikesMin = 2500;
    edited.smallAccountRatio = 0.7;
    edited.weights.style = 30;
    edited.longformCutoffSec = 25;
    edited.selectedContentTypes = ["探店"];
    const buffer = await buildConfigWorkbook(edited);
    const config = await parseConfigFile(buffer, "规则表.xlsx", defaultConfig());
    expect(config.avgLikesMin).toBe(2500);
    expect(config.smallAccountRatio).toBeCloseTo(0.7);
    expect(config.weights.style).toBe(30);
    expect(config.longformCutoffSec).toBe(25);
    expect(config.selectedContentTypes).toEqual(["探店"]);

    const result = screenCreators(
      [
        { ...creatorsFromRecords([{ 昵称: "点赞一般", 粉丝量: 50000, 平均点赞: 1800, 内容类型: "探店", 口播占比: "50%", 最长视频时长: 40, 是否有报价: "有" }], "xingtu").creators[0]! },
      ],
      config,
    );
    expect(result.recommended).toHaveLength(0);
    expect(result.rejected[0]?.rejectReasons.join("")).toContain("平均点赞");
    expect(result.rejected[0]?.verificationLabel).not.toBe(UNVERIFIED_LABEL);
  });
});
