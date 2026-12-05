import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildCsv, buildResultWorkbook, EXPORT_COLUMNS } from "../lib/export";
import { readWorkbook } from "../lib/parse";
import { screenCreators } from "../lib/screen";
import { makeCreator, testConfig } from "./helpers";

const REQUIRED = [
  "昵称",
  "粉丝量",
  "平均点赞",
  "账号类型",
  "内容形式",
  "口播占比",
  "画像匹配度",
  "意向等级",
  "是否有报价",
  "备注",
  "匹配得分",
  "推荐优先级",
  "核验状态",
];

describe("exports", () => {
  it("includes the required columns and the exact unverified label", async () => {
    const result = screenCreators(
      [
        makeCreator({ nickname: "星图号", notes: "可直接约", source: "xingtu" }),
        makeCreator({ nickname: "公开号", notes: "主页看到的", source: "public", avgLikes: 1800 }),
      ],
      testConfig({ targetCount: 5 }),
    );
    expect(result.recommended.map((item) => item.creator.nickname)).toEqual(expect.arrayContaining(["星图号", "公开号"]));

    for (const column of REQUIRED) expect(EXPORT_COLUMNS).toContain(column);
    const csv = buildCsv(result);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const header = csv.slice(1).split("\r\n")[0]?.split(",") ?? [];
    for (const column of REQUIRED) expect(header).toContain(column);
    expect(csv).toContain("未核验，需回星图二次确认");
    expect(csv).toContain("已核验（星图）");
    expect(csv).toContain("配比说明");
    expect(csv).toContain(result.mix.summary);

    const workbook = await buildResultWorkbook(result);
    const sheets = await readWorkbook(workbook);
    const recommended = sheets.find((sheet) => sheet.name === "推荐名单");
    expect(recommended).toBeTruthy();
    const columns = Object.keys(recommended?.rows[0] ?? {});
    for (const column of REQUIRED) expect(columns).toContain(column);
    const publicRow = recommended?.rows.find((row) => row["昵称"] === "公开号");
    expect(publicRow?.["核验状态"]).toBe("未核验，需回星图二次确认");
    const official = recommended?.rows.find((row) => row["昵称"] === "星图号");
    expect(official?.["核验状态"]).toBe("已核验（星图）");
    expect(sheets.map((sheet) => sheet.name)).toEqual(expect.arrayContaining(["推荐名单", "通过未入选", "未通过", "配比与条件"]));
    const mix = sheets.find((sheet) => sheet.name === "配比与条件");
    const summary = mix?.rows.find((row) => row["项目"] === "配比说明");
    expect(String(summary?.["内容"])).toContain("小号");

    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(workbook as unknown as ExcelJS.Buffer);
    expect(reloaded.getWorksheet("推荐名单")?.rowCount).toBeGreaterThan(1);
  });
});
