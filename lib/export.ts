import ExcelJS from "exceljs";
import { WEIGHT_LABELS } from "./defaults";
import { formatYuan } from "./format";
import type { AppConfig, Creator, ScoredCreator, ScreenResult, ScoringWeights } from "./types";
import { sourceLabel } from "./types";

export const EXPORT_COLUMNS = [
  "优先级序号",
  "推荐优先级",
  "是否入选推荐",
  "昵称",
  "粉丝量",
  "大小号",
  "平均点赞",
  "账号类型",
  "内容形式",
  "口播占比",
  "画像匹配度",
  "风格匹配度",
  "意向等级",
  "是否有报价",
  "报价金额",
  "可直接下单",
  "匹配得分",
  "核验状态",
  "名单性质",
  "数据来源",
  "受众年龄",
  "受众性别",
  "消费倾向",
  "风格标签",
  "备注",
  "数据提示",
  "配比说明",
] as const;

export type ExportColumn = (typeof EXPORT_COLUMNS)[number];

const POOL_HEADERS = [
  "达人昵称",
  "达人ID",
  "粉丝数",
  "平均点赞",
  "内容类型",
  "内容形式",
  "口播占比",
  "平均视频时长",
  "最长视频时长",
  "长视频占比",
  "是否纯图文",
  "受众年龄",
  "受众性别",
  "消费倾向",
  "是否有报价",
  "报价金额",
  "可直接下单",
  "风格标签",
  "备注",
  "数据来源",
] as const;

export function exportRecord(item: ScoredCreator, mixSummary: string): Record<ExportColumn, string | number> {
  return {
    优先级序号: item.priorityRank ?? "",
    推荐优先级: item.priorityLabel,
    是否入选推荐: item.inRecommended ? "是" : "否",
    昵称: item.creator.nickname,
    粉丝量: item.creator.followers,
    大小号: item.sizeBand,
    平均点赞: item.creator.avgLikes,
    账号类型: item.creator.accountTypes.join("、"),
    内容形式: item.contentFormDisplay,
    口播占比: item.oralShareLabel,
    画像匹配度: item.audienceMatchLabel,
    风格匹配度: item.styleMatch == null ? "未参与" : item.styleMatch,
    意向等级: item.intentLevel,
    是否有报价: item.quoteLabel,
    报价金额: item.creator.quoteAmount ?? "",
    可直接下单: item.creator.canOrder ? "是" : "否",
    匹配得分: item.passed ? item.score : "",
    核验状态: item.verificationLabel,
    名单性质: item.listRole,
    数据来源: sourceLabel(item.creator.source),
    受众年龄: item.creator.audienceAge,
    受众性别: item.creator.audienceGender,
    消费倾向: item.creator.audienceSpending,
    风格标签: item.creator.styleTags.join("、"),
    备注: item.creator.notes,
    数据提示: item.warnings.join("；"),
    配比说明: mixSummary,
  };
}

export function buildCsv(result: ScreenResult): string {
  const lines = [EXPORT_COLUMNS.map(csvCell).join(",")];
  for (const item of result.recommended) {
    const record = exportRecord(item, result.mix.summary);
    lines.push(EXPORT_COLUMNS.map((column) => csvCell(record[column])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

export async function buildResultWorkbook(result: ScreenResult): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "择达";
  addPeopleSheet(workbook, "推荐名单", result.recommended, result.mix.summary);
  addPeopleSheet(workbook, "通过未入选", result.waitlist, result.mix.summary);
  addRejectedSheet(workbook, result);
  addMixSheet(workbook, result);
  return workbookToBuffer(workbook);
}

export async function buildPoolWorkbook(creators: Creator[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "择达";
  const sheet = workbook.addWorksheet("达人池");
  sheet.addRow([...POOL_HEADERS]);
  for (const creator of creators) {
    sheet.addRow([
      creator.nickname,
      creator.externalId,
      creator.followers,
      creator.avgLikes,
      creator.accountTypes.join("、"),
      creator.contentForm,
      creator.oralShare == null ? "" : creator.oralShare,
      creator.medianDurationSec ?? "",
      creator.maxDurationSec ?? "",
      creator.longformShare ?? "",
      creator.imageTextOnly == null ? "" : creator.imageTextOnly ? "是" : "否",
      creator.audienceAge,
      creator.audienceGender,
      creator.audienceSpending,
      creator.hasQuote ? "有" : "无",
      creator.quoteAmount ?? "",
      creator.canOrder ? "是" : "否",
      creator.styleTags.join("、"),
      creator.notes,
      creator.source === "public" ? "公开渠道" : "巨量星图",
    ]);
  }
  styleHeader(sheet);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return workbookToBuffer(workbook);
}

export async function buildConfigWorkbook(config: AppConfig): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "择达";
  const conditions = workbook.addWorksheet("条件");
  conditions.addRow(["配置项", "值"]);
  const conditionRows: [string, string | number][] = [
    ["粉丝下限", config.followerMin ?? ""],
    ["粉丝上限", config.followerMax ?? ""],
    ["小号粉丝上限", config.smallAccountThreshold],
    ["小号目标占比", percentText(config.smallAccountRatio)],
    ["推荐人数", config.targetCount],
    ["平均点赞下限", config.avgLikesMin ?? ""],
    ["长视频秒数门槛", config.longformCutoffSec],
    ["口播占比下限", percentText(config.minOralShare)],
    ["必须口播长视频", yesNo(config.requireSpokenLongform)],
    ["受众年龄", config.audienceAge],
    ["受众性别", config.audienceGender],
    ["消费倾向", config.audienceSpending],
    ["优先有报价", yesNo(config.preferQuote)],
    ["必须有报价", yesNo(config.requireQuote)],
    ["必须可下单", yesNo(config.requireCanOrder)],
    ["已选内容类型", config.selectedContentTypes.join("、")],
  ];
  conditionRows.forEach((row) => conditions.addRow(row));
  styleHeader(conditions);

  const weights = workbook.addWorksheet("评分权重");
  weights.addRow(["维度", "权重"]);
  (Object.keys(WEIGHT_LABELS) as (keyof ScoringWeights)[]).forEach((key) => {
    weights.addRow([WEIGHT_LABELS[key], config.weights[key]]);
  });
  styleHeader(weights);

  const types = workbook.addWorksheet("内容类型");
  types.addRow(["类型", "启用"]);
  config.contentTypes.forEach((item) => types.addRow([item.name, item.enabled ? "是" : "否"]));
  styleHeader(types);

  const references = workbook.addWorksheet("对标账号");
  references.addRow(["编号", "昵称", "账号类型", "风格标签", "备注", "启用"]);
  config.references.forEach((item) => {
    references.addRow([
      item.id,
      item.nickname,
      item.accountTypes.join("、"),
      item.styleTags.join("、"),
      item.notes,
      config.selectedReferenceIds.includes(item.id) ? "是" : "否",
    ]);
  });
  styleHeader(references);

  const priority = workbook.addWorksheet("优先级");
  priority.addRow(["最低分", "档位"]);
  config.priorityTiers.forEach((item) => priority.addRow([item.minScore, item.label]));
  styleHeader(priority);

  const intent = workbook.addWorksheet("意向");
  intent.addRow(["最低分", "需要报价", "需要可下单", "意向等级"]);
  config.intentRules.forEach((item) => {
    intent.addRow([item.minScore, yesNo(item.requireQuote), yesNo(item.requireCanOrder), item.label]);
  });
  styleHeader(intent);

  const options = workbook.addWorksheet("画像选项");
  options.addRow(["类别", "选项"]);
  config.ageOptions.forEach((item) => options.addRow(["年龄", item]));
  config.genderOptions.forEach((item) => options.addRow(["性别", item]));
  config.spendingOptions.forEach((item) => options.addRow(["消费", item]));
  styleHeader(options);

  return workbookToBuffer(workbook);
}

function addPeopleSheet(workbook: ExcelJS.Workbook, name: string, rows: ScoredCreator[], summary: string) {
  const sheet = workbook.addWorksheet(name);
  sheet.addRow([...EXPORT_COLUMNS]);
  rows.forEach((item) => {
    const record = exportRecord(item, summary);
    sheet.addRow(EXPORT_COLUMNS.map((column) => record[column]));
  });
  styleHeader(sheet);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: EXPORT_COLUMNS.length } };
}

function addRejectedSheet(workbook: ExcelJS.Workbook, result: ScreenResult) {
  const sheet = workbook.addWorksheet("未通过");
  const columns = ["昵称", "粉丝量", "平均点赞", "账号类型", "内容形式", "口播占比", "核验状态", "数据来源", "未通过原因", "备注"];
  sheet.addRow(columns);
  result.rejected.forEach((item) => {
    sheet.addRow([
      item.creator.nickname,
      item.creator.followers,
      item.creator.avgLikes,
      item.creator.accountTypes.join("、"),
      item.contentFormDisplay,
      item.oralShareLabel,
      item.verificationLabel,
      sourceLabel(item.creator.source),
      item.rejectReasons.join("；"),
      item.creator.notes,
    ]);
  });
  styleHeader(sheet);
}

function addMixSheet(workbook: ExcelJS.Workbook, result: ScreenResult) {
  const sheet = workbook.addWorksheet("配比与条件");
  sheet.addRow(["项目", "内容"]);
  const mix = result.mix;
  const rows: [string, string | number][] = [
    ["配比说明", mix.summary],
    ["是否满足配比", mix.met ? "是" : "否"],
    ["目标人数", mix.targetCount],
    ["小号阈值", mix.threshold],
    ["目标小号占比", percentText(mix.ratio)],
    ["目标小号人数", mix.requestedSmall],
    ["目标大号人数", mix.requestedLarge],
    ["实际小号人数", mix.actualSmall],
    ["实际大号人数", mix.actualLarge],
    ["小号缺口", mix.smallShortfall],
    ["大号缺口", mix.largeShortfall],
    ["通过硬性条件人数", mix.passedCount],
    ["实际入选人数", mix.selectedCount],
    ["生成时间", result.generatedAt],
  ];
  rows.forEach((row) => sheet.addRow(row));
  styleHeader(sheet);
  sheet.getColumn(1).width = 22;
  sheet.getColumn(2).width = 88;
}

function styleHeader(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFF8F4EF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF8C2F27" } };
  header.alignment = { vertical: "middle" };
  header.height = 22;
  sheet.columns.forEach((column) => {
    let width = 14;
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      const length = String(cell.value ?? "").length;
      width = Math.min(48, Math.max(width, length + 2));
    });
    column.width = width;
  });
}

function csvCell(value: string | number): string {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function yesNo(value: boolean): string {
  return value ? "是" : "否";
}

function percentText(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

async function workbookToBuffer(workbook: ExcelJS.Workbook): Promise<Buffer> {
  const data = await workbook.xlsx.writeBuffer();
  return Buffer.from(data);
}

export function quoteAmountText(amount: number | null): string {
  return formatYuan(amount);
}
