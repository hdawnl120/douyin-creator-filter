import type {
  AppConfig,
  ContentTypeOption,
  IntentRule,
  PriorityTier,
  ReferenceAccount,
  ScoringWeights,
} from "./types";

export const WEIGHT_LABELS: Record<keyof ScoringWeights, string> = {
  followerFit: "粉丝区间",
  likes: "平均点赞",
  contentType: "内容类型",
  format: "口播长视频",
  audience: "受众画像",
  quote: "报价与下单",
  style: "对标风格",
};

const CONTENT_TYPES = [
  "情侣双人",
  "探店",
  "约会vlog",
  "口播测评",
  "美妆",
  "美食",
  "旅行",
  "数码",
];

const DEFAULT_SELECTED = ["情侣双人", "探店", "约会vlog", "口播测评"];

export function defaultReferences(): ReferenceAccount[] {
  return [
    {
      id: "r1",
      nickname: "周末双人",
      accountTypes: ["情侣双人"],
      styleTags: ["城市情侣", "日常", "口播", "生活方式"],
      notes: "语气松弛，双人出镜口播",
    },
    {
      id: "r2",
      nickname: "巷子里吃饭",
      accountTypes: ["探店"],
      styleTags: ["餐厅", "城市", "口播", "真实体验"],
      notes: "到店实拍，口播点评具体",
    },
    {
      id: "r3",
      nickname: "把话说清楚",
      accountTypes: ["口播测评"],
      styleTags: ["口播", "测评", "单人出镜", "清单"],
      notes: "单人对镜，结构清楚",
    },
  ];
}

export function defaultConfig(): AppConfig {
  const references = defaultReferences();
  return {
    version: 1,
    followerMin: 5000,
    followerMax: 800000,
    smallAccountThreshold: 100000,
    smallAccountRatio: 0.6,
    targetCount: 12,
    avgLikesMin: 1000,
    contentTypes: CONTENT_TYPES.map((name) => ({ name, enabled: true })),
    selectedContentTypes: [...DEFAULT_SELECTED],
    longformCutoffSec: 20,
    minOralShare: 0.3,
    requireSpokenLongform: true,
    audienceAge: "",
    audienceGender: "",
    audienceSpending: "",
    preferQuote: true,
    requireQuote: false,
    requireCanOrder: false,
    weights: {
      followerFit: 6,
      likes: 18,
      contentType: 18,
      format: 20,
      audience: 8,
      quote: 14,
      style: 16,
    },
    priorityTiers: [
      { minScore: 85, label: "P1 优先" },
      { minScore: 70, label: "P2 推荐" },
      { minScore: 0, label: "P3 备选" },
    ],
    intentRules: [
      { minScore: 80, requireQuote: true, requireCanOrder: true, label: "高意向" },
      { minScore: 80, requireQuote: true, requireCanOrder: false, label: "较高意向" },
      { minScore: 68, requireQuote: false, requireCanOrder: false, label: "中意向" },
      { minScore: 50, requireQuote: false, requireCanOrder: false, label: "低意向" },
      { minScore: 0, requireQuote: false, requireCanOrder: false, label: "观望" },
    ],
    references,
    selectedReferenceIds: references.map((item) => item.id),
    ageOptions: ["18-23", "24-30", "31-40", "41-50", "50+"],
    genderOptions: ["女性为主", "男性为主", "均衡"],
    spendingOptions: ["偏低", "中等", "偏高"],
  };
}

export function sanitizeConfig(input: Partial<AppConfig> | null | undefined): AppConfig {
  const base = defaultConfig();
  const source = input ?? {};
  const weights = sanitizeWeights(source.weights, base.weights);
  let followerMin = optionalNumber(source.followerMin, base.followerMin);
  let followerMax = optionalNumber(source.followerMax, base.followerMax);
  if (followerMin != null && followerMax != null && followerMin > followerMax) {
    const swap = followerMin;
    followerMin = followerMax;
    followerMax = swap;
  }

  const contentTypes = sanitizeContentTypes(source.contentTypes, base.contentTypes);
  let selectedContentTypes = stringList(source.selectedContentTypes);
  if (source.selectedContentTypes == null) selectedContentTypes = [...base.selectedContentTypes];
  for (const name of selectedContentTypes) {
    if (!contentTypes.some((item) => item.name === name)) {
      contentTypes.push({ name, enabled: true });
    }
  }

  const references = sanitizeReferences(source.references, base.references);
  let selectedReferenceIds = stringList(source.selectedReferenceIds);
  if (source.selectedReferenceIds == null) {
    selectedReferenceIds = references.map((item) => item.id);
  }
  selectedReferenceIds = selectedReferenceIds.filter((id) => references.some((item) => item.id === id));

  return {
    version: 1,
    followerMin,
    followerMax,
    smallAccountThreshold: Math.max(0, finite(source.smallAccountThreshold, base.smallAccountThreshold)),
    smallAccountRatio: share(source.smallAccountRatio, base.smallAccountRatio),
    targetCount: clamp(Math.round(finite(source.targetCount, base.targetCount)), 1, 500),
    avgLikesMin: optionalNumber(source.avgLikesMin, base.avgLikesMin),
    contentTypes,
    selectedContentTypes,
    longformCutoffSec: Math.max(1, finite(source.longformCutoffSec, base.longformCutoffSec)),
    minOralShare: share(source.minOralShare, base.minOralShare),
    requireSpokenLongform: bool(source.requireSpokenLongform, base.requireSpokenLongform),
    audienceAge: text(source.audienceAge),
    audienceGender: text(source.audienceGender),
    audienceSpending: text(source.audienceSpending),
    preferQuote: bool(source.preferQuote, base.preferQuote),
    requireQuote: bool(source.requireQuote, base.requireQuote),
    requireCanOrder: bool(source.requireCanOrder, base.requireCanOrder),
    weights,
    priorityTiers: sanitizeTiers(source.priorityTiers, base.priorityTiers),
    intentRules: sanitizeIntent(source.intentRules, base.intentRules),
    references,
    selectedReferenceIds,
    ageOptions: nonEmptyList(source.ageOptions, base.ageOptions),
    genderOptions: nonEmptyList(source.genderOptions, base.genderOptions),
    spendingOptions: nonEmptyList(source.spendingOptions, base.spendingOptions),
  };
}

function sanitizeWeights(
  value: Partial<ScoringWeights> | undefined,
  base: ScoringWeights,
): ScoringWeights {
  const next = { ...base };
  if (!value) return next;
  (Object.keys(base) as (keyof ScoringWeights)[]).forEach((key) => {
    const raw = value[key];
    if (raw == null || raw === ("" as unknown)) return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) next[key] = Math.max(0, parsed);
  });
  return next;
}

function sanitizeContentTypes(
  value: ContentTypeOption[] | undefined,
  base: ContentTypeOption[],
): ContentTypeOption[] {
  if (!Array.isArray(value) || value.length === 0) return base.map((item) => ({ ...item }));
  const seen = new Set<string>();
  const next: ContentTypeOption[] = [];
  for (const item of value) {
    const name = text(item?.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    next.push({ name, enabled: item?.enabled !== false });
  }
  return next.length > 0 ? next : base.map((item) => ({ ...item }));
}

function sanitizeReferences(
  value: ReferenceAccount[] | undefined,
  base: ReferenceAccount[],
): ReferenceAccount[] {
  if (!Array.isArray(value)) return base.map((item) => ({ ...item, accountTypes: [...item.accountTypes], styleTags: [...item.styleTags] }));
  const next: ReferenceAccount[] = [];
  value.forEach((item, index) => {
    const nickname = text(item?.nickname);
    if (!nickname) return;
    next.push({
      id: text(item?.id) || `r${index + 1}`,
      nickname,
      accountTypes: stringList(item?.accountTypes),
      styleTags: stringList(item?.styleTags),
      notes: text(item?.notes),
    });
  });
  return next;
}

function sanitizeTiers(value: PriorityTier[] | undefined, base: PriorityTier[]): PriorityTier[] {
  if (!Array.isArray(value) || value.length === 0) return base.map((item) => ({ ...item }));
  const next = value
    .map((item) => ({
      minScore: finite(item?.minScore, 0),
      label: text(item?.label),
    }))
    .filter((item) => item.label);
  return next.length > 0 ? next : base.map((item) => ({ ...item }));
}

function sanitizeIntent(value: IntentRule[] | undefined, base: IntentRule[]): IntentRule[] {
  if (!Array.isArray(value) || value.length === 0) return base.map((item) => ({ ...item }));
  const next = value
    .map((item) => ({
      minScore: finite(item?.minScore, 0),
      requireQuote: bool(item?.requireQuote, false),
      requireCanOrder: bool(item?.requireCanOrder, false),
      label: text(item?.label),
    }))
    .filter((item) => item.label);
  return next.length > 0 ? next : base.map((item) => ({ ...item }));
}

function nonEmptyList(value: unknown, fallback: string[]): string[] {
  const list = stringList(value);
  return list.length > 0 ? list : [...fallback];
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => text(item)).filter(Boolean);
}

function text(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

function finite(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(/,/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function optionalNumber(value: unknown, fallback: number | null): number | null {
  if (value === undefined) return fallback;
  if (value === null || value === "") return null;
  const parsed = finite(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const token = value.trim().toLowerCase();
    if (["是", "有", "true", "1", "yes", "y"].includes(token)) return true;
    if (["否", "无", "false", "0", "no", "n"].includes(token)) return false;
  }
  return fallback;
}

/** Accepts 0.6, 60, or "60%". Values above 1 are treated as percents. */
export function share(value: unknown, fallback: number): number {
  if (typeof value === "string" && value.trim().endsWith("%")) {
    const parsed = Number(value.trim().slice(0, -1));
    if (!Number.isFinite(parsed)) return clamp(fallback, 0, 1);
    return clamp(parsed / 100, 0, 1);
  }
  const parsed = finite(value, Number.NaN);
  if (!Number.isFinite(parsed)) return clamp(fallback, 0, 1);
  if (parsed > 1 && parsed <= 100) return parsed / 100;
  return clamp(parsed, 0, 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
