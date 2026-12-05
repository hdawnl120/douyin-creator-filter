import ExcelJS from "exceljs";
import iconv from "iconv-lite";
import { sanitizeConfig, share } from "./defaults";
import type {
  AppConfig,
  ContentTypeOption,
  Creator,
  DataSource,
  ImportMode,
  IntentRule,
  ParsePoolResult,
  PriorityTier,
  ReferenceAccount,
  ScoringWeights,
} from "./types";

type PoolField =
  | "nickname"
  | "externalId"
  | "followers"
  | "avgLikes"
  | "accountTypes"
  | "contentForm"
  | "oralShare"
  | "medianDurationSec"
  | "maxDurationSec"
  | "longformShare"
  | "imageTextOnly"
  | "shortOnly"
  | "audienceAge"
  | "audienceGender"
  | "audienceSpending"
  | "hasQuote"
  | "quoteAmount"
  | "canOrder"
  | "styleTags"
  | "notes"
  | "source";

const FIELD_ALIASES: { field: PoolField; aliases: string[] }[] = [
  { field: "nickname", aliases: ["达人昵称", "账号昵称", "账号名", "达人名称", "作者昵称", "昵称", "nickname", "name", "达人"] },
  { field: "externalId", aliases: ["达人id", "星图id", "账号id", "抖音号", "id", "creator_id"] },
  { field: "followers", aliases: ["粉丝量", "粉丝数", "粉丝总数", "粉丝", "followers", "fans"] },
  { field: "avgLikes", aliases: ["平均点赞", "平均点赞数", "点赞中位数", "预估均赞", "均赞", "avg_likes", "avglikes"] },
  { field: "accountTypes", aliases: ["账号类型", "内容方向", "内容类型", "达人类型", "垂类", "account_type", "类型"] },
  { field: "contentForm", aliases: ["内容形式", "内容形态", "作品形式", "content_form"] },
  { field: "oralShare", aliases: ["口播占比", "口播比例", "口播份额", "oral_share"] },
  { field: "maxDurationSec", aliases: ["最长视频时长", "最长时长", "最大时长", "max_duration"] },
  { field: "medianDurationSec", aliases: ["视频时长中位数", "时长中位数", "平均视频时长", "平均时长", "视频时长", "median_duration"] },
  { field: "longformShare", aliases: ["长视频占比", "长视频比例", "longform_share"] },
  { field: "imageTextOnly", aliases: ["是否纯图文", "纯图文", "图文号", "image_only"] },
  { field: "shortOnly", aliases: ["是否纯短视频", "纯短视频", "全短视频", "short_only"] },
  { field: "audienceAge", aliases: ["受众年龄", "粉丝年龄", "年龄画像", "主要年龄", "audience_age", "年龄"] },
  { field: "audienceGender", aliases: ["受众性别", "粉丝性别", "性别画像", "主要性别", "audience_gender", "性别"] },
  { field: "audienceSpending", aliases: ["消费倾向", "消费力", "消费能力", "客单价倾向", "spending"] },
  { field: "quoteAmount", aliases: ["报价金额", "星图报价金额", "21-60s报价", "60s报价", "price"] },
  { field: "hasQuote", aliases: ["是否有报价", "有无报价", "有报价", "是否报价", "星图报价", "has_quote"] },
  { field: "canOrder", aliases: ["可直接下单", "是否可下单", "可下单", "星图可下单", "can_order"] },
  { field: "styleTags", aliases: ["风格标签", "内容标签", "风格", "标签", "style_tags", "tags"] },
  { field: "notes", aliases: ["备注", "说明", "notes", "remark"] },
  { field: "source", aliases: ["数据来源", "核验来源", "来源", "source"] },
];

const CONDITION_FIELDS: Record<string, keyof AppConfig> = {
  粉丝下限: "followerMin",
  粉丝量下限: "followerMin",
  粉丝上限: "followerMax",
  粉丝量上限: "followerMax",
  小号粉丝上限: "smallAccountThreshold",
  小号阈值: "smallAccountThreshold",
  小号目标占比: "smallAccountRatio",
  大小号配比: "smallAccountRatio",
  推荐人数: "targetCount",
  目标人数: "targetCount",
  平均点赞下限: "avgLikesMin",
  均赞下限: "avgLikesMin",
  长视频秒数门槛: "longformCutoffSec",
  口播时长门槛: "longformCutoffSec",
  口播占比下限: "minOralShare",
  必须口播长视频: "requireSpokenLongform",
  受众年龄: "audienceAge",
  受众性别: "audienceGender",
  消费倾向: "audienceSpending",
  优先有报价: "preferQuote",
  必须有报价: "requireQuote",
  必须可下单: "requireCanOrder",
  已选内容类型: "selectedContentTypes",
};

const WEIGHT_FIELDS: Record<string, keyof ScoringWeights> = {
  粉丝区间: "followerFit",
  粉丝契合: "followerFit",
  平均点赞: "likes",
  点赞: "likes",
  内容类型: "contentType",
  账号类型: "contentType",
  内容形式: "format",
  口播长视频: "format",
  受众画像: "audience",
  画像: "audience",
  报价与下单: "quote",
  报价: "quote",
  对标风格: "style",
  风格匹配: "style",
  风格: "style",
};

export class UserInputError extends Error {}

export async function parsePoolFile(data: Buffer, filename: string, mode: ImportMode): Promise<ParsePoolResult> {
  const records = await readTable(data, filename);
  return creatorsFromRecords(records, mode);
}

export async function parseConfigFile(data: Buffer, filename: string, current: AppConfig): Promise<AppConfig> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const records = parseCsv(decodeText(data));
    return applyConditionRecords(current, records);
  }
  const sheets = await readWorkbook(data);
  if (sheets.length === 0) throw new UserInputError("规则表是空的。");
  return applyConfigSheets(current, sheets);
}

export function creatorsFromRecords(records: Record<string, unknown>[], mode: ImportMode): ParsePoolResult {
  if (records.length === 0) throw new UserInputError("表格里没有数据行。");
  const headerMap = mapHeaders(records);
  if (!headerMap.fields.has("nickname")) {
    throw new UserInputError("无法识别表头。至少需要「昵称」或「达人昵称」列。");
  }
  const warnings: string[] = [];
  if (!headerMap.fields.has("hasQuote") && !headerMap.fields.has("quoteAmount")) {
    warnings.push("表中没有报价列，缺省按无报价处理。");
  }
  if (!headerMap.fields.has("canOrder")) {
    warnings.push("表中没有「可直接下单」列，缺省按不可直接下单处理。");
  }
  if (!headerMap.fields.has("source")) {
    warnings.push(mode === "xingtu" ? "表中没有「数据来源」列，已按星图导出视为已核验。" : "表中没有「数据来源」列，已按未核验处理。");
  }
  const creators: Creator[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  records.forEach((record, index) => {
    const raw = pickFields(record, headerMap.map);
    const nickname = text(raw.nickname);
    if (!nickname) {
      skipped += 1;
      return;
    }
    const creator = creatorFromRaw(raw, nickname, index, mode);
    let id = creator.id;
    if (seen.has(id)) id = `${id}-${index + 2}`;
    seen.add(id);
    creators.push({ ...creator, id });
  });
  if (skipped > 0) warnings.push(`跳过 ${skipped} 行：没有昵称。`);
  if (creators.length === 0) throw new UserInputError("没有读到达人。请确认第一行是表头，且昵称列有内容。");
  return { creators, warnings, recognizedColumns: headerMap.recognized };
}

export function applyConfigSheets(
  current: AppConfig,
  sheets: { name: string; rows: Record<string, unknown>[] }[],
): AppConfig {
  const next: AppConfig = structuredClone(sanitizeConfig(current));
  let touched = false;
  for (const sheet of sheets) {
    const kind = sheetKind(sheet.name, sheet.rows);
    if (kind === "conditions") {
      applyConditionRecords(next, sheet.rows, next);
      touched = true;
    } else if (kind === "weights") {
      applyWeights(next, sheet.rows);
      touched = true;
    } else if (kind === "types") {
      applyTypes(next, sheet.rows);
      touched = true;
    } else if (kind === "refs") {
      applyReferences(next, sheet.rows);
      touched = true;
    } else if (kind === "priority") {
      applyPriority(next, sheet.rows);
      touched = true;
    } else if (kind === "intent") {
      applyIntent(next, sheet.rows);
      touched = true;
    } else if (kind === "options") {
      applyOptions(next, sheet.rows);
      touched = true;
    }
  }
  if (!touched) {
    throw new UserInputError("没有识别到规则表。请使用「下载规则表」里的工作表：条件、评分权重、内容类型、对标账号、优先级、意向。");
  }
  return sanitizeConfig(next);
}

function applyConditionRecords(current: AppConfig, rows: Record<string, unknown>[], target = structuredClone(sanitizeConfig(current))): AppConfig {
  for (const row of rows) {
    const pair = keyValue(row);
    if (!pair) continue;
    const field = CONDITION_FIELDS[normalizeKey(pair.key)];
    if (!field) continue;
    assignCondition(target, field, pair.value);
  }
  return sanitizeConfig(target);
}

function assignCondition(config: AppConfig, field: keyof AppConfig, value: unknown): void {
  if (field === "selectedContentTypes") {
    config.selectedContentTypes = splitList(value);
    return;
  }
  if (field === "followerMin" || field === "followerMax" || field === "avgLikesMin") {
    const empty = value == null || String(value).trim() === "";
    (config[field] as number | null) = empty ? null : parseLooseNumber(value);
    return;
  }
  if (field === "smallAccountRatio" || field === "minOralShare") {
    (config[field] as number) = share(value, config[field] as number);
    return;
  }
  if (field === "smallAccountThreshold" || field === "targetCount" || field === "longformCutoffSec") {
    const parsed = parseLooseNumber(value);
    if (parsed != null) (config[field] as number) = parsed;
    return;
  }
  if (field === "requireSpokenLongform" || field === "preferQuote" || field === "requireQuote" || field === "requireCanOrder") {
    const parsed = parseBool(value);
    if (parsed != null) (config[field] as boolean) = parsed;
    return;
  }
  if (field === "audienceAge" || field === "audienceGender" || field === "audienceSpending") {
    (config[field] as string) = text(value);
  }
}

function applyWeights(config: AppConfig, rows: Record<string, unknown>[]): void {
  for (const row of rows) {
    const name = text(cell(row, ["维度", "项目", "权重项", "名称"]));
    const raw = cell(row, ["权重", "分值", "值"]);
    const key = WEIGHT_FIELDS[normalizeKey(name)];
    const parsed = parseLooseNumber(raw);
    if (key && parsed != null) config.weights[key] = Math.max(0, parsed);
  }
}

function applyTypes(config: AppConfig, rows: Record<string, unknown>[]): void {
  const next: ContentTypeOption[] = [];
  for (const row of rows) {
    const name = text(cell(row, ["类型", "名称", "内容类型", "账号类型"]));
    if (!name) continue;
    const enabled = parseBool(cell(row, ["启用", "可选", "是否启用"]));
    next.push({ name, enabled: enabled !== false });
  }
  if (next.length > 0) config.contentTypes = next;
}

function applyReferences(config: AppConfig, rows: Record<string, unknown>[]): void {
  const next: ReferenceAccount[] = [];
  const selected: string[] = [];
  let sawEnabled = false;
  rows.forEach((row, index) => {
    const nickname = text(cell(row, ["昵称", "达人昵称", "账号", "名称"]));
    if (!nickname) return;
    const id = text(cell(row, ["编号", "id"])) || `r${index + 1}`;
    const enabledCell = cell(row, ["启用", "参与匹配", "是否启用"]);
    const enabled = parseBool(enabledCell);
    if (enabledCell != null && String(enabledCell).trim() !== "") sawEnabled = true;
    next.push({
      id,
      nickname,
      accountTypes: splitList(cell(row, ["账号类型", "内容类型", "类型"])),
      styleTags: splitList(cell(row, ["风格标签", "标签", "风格"])),
      notes: text(cell(row, ["备注", "说明"])),
    });
    if (enabled !== false) selected.push(id);
  });
  if (next.length > 0) {
    config.references = next;
    config.selectedReferenceIds = sawEnabled ? selected : next.map((item) => item.id);
  }
}

function applyPriority(config: AppConfig, rows: Record<string, unknown>[]): void {
  const next: PriorityTier[] = [];
  for (const row of rows) {
    const label = text(cell(row, ["档位", "优先级", "名称"]));
    const minScore = parseLooseNumber(cell(row, ["最低分", "分数", "得分"]));
    if (!label || minScore == null) continue;
    next.push({ label, minScore });
  }
  if (next.length > 0) config.priorityTiers = next;
}

function applyIntent(config: AppConfig, rows: Record<string, unknown>[]): void {
  const next: IntentRule[] = [];
  for (const row of rows) {
    const label = text(cell(row, ["意向等级", "等级", "名称"]));
    const minScore = parseLooseNumber(cell(row, ["最低分", "分数", "得分"]));
    if (!label || minScore == null) continue;
    next.push({
      label,
      minScore,
      requireQuote: parseBool(cell(row, ["需要报价", "必须报价", "报价"])) === true,
      requireCanOrder: parseBool(cell(row, ["需要可下单", "必须可下单", "可下单"])) === true,
    });
  }
  if (next.length > 0) config.intentRules = next;
}

function applyOptions(config: AppConfig, rows: Record<string, unknown>[]): void {
  const ages: string[] = [];
  const genders: string[] = [];
  const spends: string[] = [];
  for (const row of rows) {
    const kind = normalizeKey(text(cell(row, ["类别", "维度", "项目"])));
    const option = text(cell(row, ["选项", "取值", "名称"]));
    if (!option) continue;
    if (/年龄/.test(kind)) ages.push(option);
    else if (/性别/.test(kind)) genders.push(option);
    else if (/消费/.test(kind)) spends.push(option);
  }
  if (ages.length > 0) config.ageOptions = ages;
  if (genders.length > 0) config.genderOptions = genders;
  if (spends.length > 0) config.spendingOptions = spends;
}

function creatorFromRaw(raw: Partial<Record<PoolField, unknown>>, nickname: string, index: number, mode: ImportMode): Creator {
  const externalId = text(raw.externalId);
  const followers = parseLooseNumber(raw.followers) ?? 0;
  const avgLikes = parseLooseNumber(raw.avgLikes) ?? 0;
  const accountTypes = splitList(raw.accountTypes);
  const contentForm = text(raw.contentForm);
  const oralShare = parseShare(raw.oralShare);
  let medianDurationSec = parseDurationSec(raw.medianDurationSec);
  let maxDurationSec = parseDurationSec(raw.maxDurationSec);
  const longformShare = parseShare(raw.longformShare);
  const imageFlag = parseBool(raw.imageTextOnly);
  const shortFlag = parseBool(raw.shortOnly);
  const quoteFromAmount = parseLooseNumber(raw.quoteAmount);
  const quoteFlag = parseBool(raw.hasQuote);
  let quoteAmount = quoteFromAmount;
  let hasQuote = quoteFlag === true || (quoteAmount != null && quoteAmount > 0);
  if (quoteFlag === false && (quoteAmount == null || quoteAmount <= 0)) hasQuote = false;
  if (quoteFlag === true) hasQuote = true;
  if (quoteAmount == null && typeof raw.hasQuote === "number" && raw.hasQuote > 1) {
    quoteAmount = raw.hasQuote;
    hasQuote = true;
  }
  const numericQuote = parseLooseNumber(raw.hasQuote);
  if (quoteFlag == null && numericQuote != null && numericQuote > 1 && quoteAmount == null) {
    quoteAmount = numericQuote;
    hasQuote = numericQuote > 0;
  }
  const canOrder = parseBool(raw.canOrder) === true;
  let imageTextOnly = imageFlag;
  if (imageTextOnly == null && contentForm) {
    if (/纯图文|仅图文|图文笔记|图文为主/.test(contentForm) && !/视频|口播/.test(contentForm)) imageTextOnly = true;
    else if (/视频|口播/.test(contentForm)) imageTextOnly = false;
  }
  if (shortFlag === true && maxDurationSec == null && medianDurationSec == null) {
    maxDurationSec = 1;
    medianDurationSec = 1;
  }
  return {
    id: externalId ? `id-${externalId}` : `row-${index + 2}-${nickname}`,
    externalId,
    nickname,
    followers,
    avgLikes,
    accountTypes,
    contentForm,
    oralShare,
    medianDurationSec,
    maxDurationSec,
    longformShare,
    imageTextOnly,
    audienceAge: text(raw.audienceAge),
    audienceGender: text(raw.audienceGender),
    audienceSpending: text(raw.audienceSpending),
    hasQuote,
    quoteAmount: hasQuote ? quoteAmount : quoteAmount && quoteAmount > 0 ? quoteAmount : null,
    canOrder,
    styleTags: splitList(raw.styleTags),
    notes: text(raw.notes),
    source: parseSource(raw.source, mode),
  };
}

export function parseSource(value: unknown, mode: ImportMode): DataSource {
  const raw = text(value);
  if (!raw) return mode === "xingtu" ? "xingtu" : "public";
  if (/未核验|公开渠道|站外|public/i.test(raw)) return "public";
  if (/星图|xingtu|巨量/i.test(raw)) return "xingtu";
  if (/公开/.test(raw)) return "public";
  return mode === "xingtu" ? "xingtu" : "public";
}

export function parseLooseNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value == null) return null;
  let token = String(value).trim();
  if (!token || token === "-" || token === "—" || token === "无") return null;
  token = token.replace(/,/g, "").replace(/，/g, "").replace(/\s/g, "");
  let multiplier = 1;
  if (token.endsWith("亿")) {
    multiplier = 100000000;
    token = token.slice(0, -1);
  } else if (token.endsWith("万")) {
    multiplier = 10000;
    token = token.slice(0, -1);
  } else if (/[wW]$/.test(token)) {
    multiplier = 10000;
    token = token.slice(0, -1);
  }
  token = token.replace(/元|人|个|次/g, "");
  if (!token) return null;
  const parsed = Number(token);
  if (!Number.isFinite(parsed)) return null;
  return parsed * multiplier;
}

export function parseShare(value: unknown): number | null {
  if (typeof value === "string" && value.trim().endsWith("%")) {
    const parsed = parseLooseNumber(value.trim().slice(0, -1));
    return parsed == null ? null : clamp(parsed / 100, 0, 1);
  }
  const parsed = parseLooseNumber(value);
  if (parsed == null) return null;
  if (parsed > 1 && parsed <= 100) return parsed / 100;
  if (parsed >= 0 && parsed <= 1) return parsed;
  return null;
}

export function parseDurationSec(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value == null) return null;
  const token = String(value).trim();
  if (!token || token === "-" || token === "—") return null;
  if (token.includes("分")) {
    const match = token.match(/(\d+(?:\.\d+)?)\s*分\s*(\d+(?:\.\d+)?)?/);
    if (match) return Number(match[1]) * 60 + Number(match[2] ?? 0);
  }
  const clock = token.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (clock) {
    if (clock[3] != null) return Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
    return Number(clock[1]) * 60 + Number(clock[2]);
  }
  return parseLooseNumber(token.replace(/秒|s$/i, ""));
}

export function parseBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    if (value === 0) return false;
    if (value === 1) return true;
    return null;
  }
  const token = text(value).toLowerCase();
  if (!token) return null;
  if (["是", "有", "yes", "true", "y", "1", "可", "已报价", "能"].includes(token)) return true;
  if (["否", "无", "no", "false", "n", "0", "不可", "未报价", "不能", "无报价"].includes(token)) return false;
  return null;
}

export function splitList(value: unknown): string[] {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value.flatMap((item) => splitList(item));
  return String(value)
    .split(/[,，、/|;；\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseCsv(text: string): Record<string, string>[] {
  const table = parseCsvTable(text.replace(/^\uFEFF/, ""));
  if (table.length === 0) return [];
  const headers = table[0].map((item) => item.trim());
  const rows: Record<string, string>[] = [];
  for (const line of table.slice(1)) {
    if (line.every((cellValue) => !cellValue.trim())) continue;
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      if (!header) return;
      record[header] = line[index] ?? "";
    });
    rows.push(record);
  }
  return rows;
}

export function decodeText(data: Buffer): string {
  if (data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) {
    return data.subarray(3).toString("utf8");
  }
  const utf8 = data.toString("utf8");
  if (!utf8.includes("\uFFFD") && /昵称|粉丝|达人|账号|配置项|权重/.test(utf8)) return utf8;
  const gbk = iconv.decode(data, "gbk");
  if (/昵称|粉丝|达人|账号|配置项|权重/.test(gbk)) return gbk;
  return utf8;
}

async function readTable(data: Buffer, filename: string): Promise<Record<string, unknown>[]> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return parseCsv(decodeText(data));
  if (lower.endsWith(".xls") && !lower.endsWith(".xlsx")) {
    throw new UserInputError("暂不支持旧版 .xls。请在 Excel 里另存为 .xlsx 或 CSV。");
  }
  const sheets = await readWorkbook(data);
  const sheet = sheets.find((item) => item.rows.length > 0) ?? sheets[0];
  if (!sheet || sheet.rows.length === 0) throw new UserInputError("表格里没有数据行。");
  return sheet.rows;
}

export async function readWorkbook(data: Buffer): Promise<{ name: string; rows: Record<string, unknown>[] }[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(data as unknown as ExcelJS.Buffer);
  } catch {
    throw new UserInputError("这个文件不是可读取的 Excel。请上传 .xlsx 或 CSV。");
  }
  return workbook.worksheets.map((sheet) => {
    const headerRow = sheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: false }, (cell, col) => {
      headers[col] = cellToString(cell.value).trim();
    });
    const rows: Record<string, unknown>[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const record: Record<string, unknown> = {};
      let any = false;
      headers.forEach((header, col) => {
        if (!header) return;
        const value = unwrapCell(row.getCell(col).value);
        if (value != null && value !== "") any = true;
        record[header] = value ?? "";
      });
      if (any) rows.push(record);
    });
    return { name: sheet.name, rows };
  });
}

function mapHeaders(records: Record<string, unknown>[]): {
  map: Map<string, PoolField>;
  fields: Set<PoolField>;
  recognized: string[];
} {
  const headers = [...new Set(records.flatMap((record) => Object.keys(record)))];
  const rules = FIELD_ALIASES.flatMap((item) =>
    item.aliases.map((alias) => ({ field: item.field, norm: normalizeKey(alias) })),
  ).sort((a, b) => b.norm.length - a.norm.length);
  const map = new Map<string, PoolField>();
  const fields = new Set<PoolField>();
  const recognized: string[] = [];
  for (const rule of rules) {
    if (fields.has(rule.field)) continue;
    const header = headers.find((item) => !map.has(item) && normalizeKey(item) === rule.norm);
    if (!header) continue;
    map.set(header, rule.field);
    fields.add(rule.field);
    recognized.push(header);
  }
  return { map, fields, recognized };
}

function pickFields(record: Record<string, unknown>, map: Map<string, PoolField>): Partial<Record<PoolField, unknown>> {
  const raw: Partial<Record<PoolField, unknown>> = {};
  for (const [header, value] of Object.entries(record)) {
    const field = map.get(header);
    if (field) raw[field] = value;
  }
  return raw;
}

function sheetKind(name: string, rows: Record<string, unknown>[]): string {
  const label = name.replace(/\s/g, "");
  if (/权重/.test(label)) return "weights";
  if (/内容类型|账号类型词/.test(label)) return "types";
  if (/对标|参考账号|标杆/.test(label)) return "refs";
  if (/优先级|档位/.test(label)) return "priority";
  if (/意向/.test(label)) return "intent";
  if (/选项|画像选项/.test(label)) return "options";
  if (/条件|配置|规则/.test(label)) return "conditions";
  const headers = Object.keys(rows[0] ?? {}).join("");
  if (/权重/.test(headers) && /维度|项目/.test(headers)) return "weights";
  if (/配置项|键/.test(headers)) return "conditions";
  return "unknown";
}

function keyValue(row: Record<string, unknown>): { key: string; value: unknown } | null {
  const entries = Object.entries(row);
  if (entries.length < 2) return null;
  const keyEntry = entries.find(([header]) => /配置项|键|项目|字段|名称/.test(header));
  const valueEntry = entries.find(([header]) => header !== keyEntry?.[0] && /值|内容|设置/.test(header));
  if (keyEntry && valueEntry) return { key: text(keyEntry[1]), value: valueEntry[1] };
  return { key: text(entries[0][1]), value: entries[1][1] };
}

function cell(row: Record<string, unknown>, names: string[]): unknown {
  for (const [header, value] of Object.entries(row)) {
    const norm = normalizeKey(header);
    if (names.some((name) => normalizeKey(name) === norm)) return value;
  }
  return undefined;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "").replace(/[（）()【】[\]_%％:：]/g, "");
}

function text(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

function unwrapCell(value: ExcelJS.CellValue): unknown {
  if (value == null) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text).join("");
    }
    if ("result" in value) return unwrapCell(value.result as ExcelJS.CellValue);
    if ("text" in value && typeof value.text === "string") return value.text;
  }
  return value;
}

function cellToString(value: ExcelJS.CellValue): string {
  const unwrapped = unwrapCell(value);
  if (unwrapped == null) return "";
  return String(unwrapped);
}

function parseCsvTable(text: string): string[][] {
  const source = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cellValue = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cellValue += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cellValue += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cellValue);
      cellValue = "";
    } else if (char === "\n") {
      row.push(cellValue);
      rows.push(row);
      row = [];
      cellValue = "";
    } else {
      cellValue += char;
    }
  }
  if (cellValue.length > 0 || row.length > 0) {
    row.push(cellValue);
    rows.push(row);
  }
  return rows;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
