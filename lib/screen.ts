import { sanitizeConfig } from "./defaults";
import { contentFormText, formatFollowers, formatPercent, oralText, quoteText } from "./format";
import type {
  AppConfig,
  Creator,
  IntentRule,
  MixReport,
  PriorityTier,
  ReferenceAccount,
  ScoreBreakdown,
  ScoreKey,
  ScoredCreator,
  ScreenResult,
  ScoringWeights,
} from "./types";
import { listRole, verificationLabel } from "./types";

const SCORE_KEYS: ScoreKey[] = [
  "followerFit",
  "likes",
  "contentType",
  "format",
  "audience",
  "quote",
  "style",
];

export function plannedMix(targetCount: number, ratio: number): { small: number; large: number } {
  const target = Math.max(0, Math.round(targetCount));
  let small = Math.round(target * ratio);
  if (ratio <= 0) small = 0;
  if (ratio >= 1) small = target;
  small = Math.min(target, Math.max(0, small));
  return { small, large: target - small };
}

export function screenCreators(creators: Creator[], rawConfig: Partial<AppConfig>): ScreenResult {
  const config = sanitizeConfig(rawConfig);
  const references = config.references.filter((item) => config.selectedReferenceIds.includes(item.id));
  const judged = creators.map((creator) => judge(creator, config, references));
  const passed = judged.filter((item) => item.passed).sort(compareScore);
  const rejected = judged
    .filter((item) => !item.passed)
    .sort((a, b) => a.rejectReasons[0]?.localeCompare(b.rejectReasons[0] ?? "", "zh") || a.creator.nickname.localeCompare(b.creator.nickname, "zh"));

  const { selected, mix } = selectWithMix(passed, config);
  const selectedIds = new Set(selected.map((item) => item.creator.id));
  const recommended = selected.map((item, index) => ({
    ...item,
    inRecommended: true,
    priorityRank: index + 1,
    priorityLabel: tierLabel(item.score, config.priorityTiers),
    intentLevel: intentLabel(item.score, item.creator, config.intentRules),
  }));
  const waitlist = passed
    .filter((item) => !selectedIds.has(item.creator.id))
    .map((item) => ({
      ...item,
      inRecommended: false,
      priorityRank: null,
      priorityLabel: tierLabel(item.score, config.priorityTiers),
      intentLevel: intentLabel(item.score, item.creator, config.intentRules),
    }));

  return {
    recommended,
    waitlist,
    rejected,
    mix,
    generatedAt: new Date().toISOString(),
  };
}

function judge(creator: Creator, config: AppConfig, references: ReferenceAccount[]): ScoredCreator {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const format = assessFormat(creator, config);

  if (config.followerMin != null && creator.followers < config.followerMin) {
    reasons.push(`粉丝量 ${formatFollowers(creator.followers)} 低于下限 ${formatFollowers(config.followerMin)}`);
  }
  if (config.followerMax != null && creator.followers > config.followerMax) {
    reasons.push(`粉丝量 ${formatFollowers(creator.followers)} 高于上限 ${formatFollowers(config.followerMax)}`);
  }
  if (config.avgLikesMin != null && creator.avgLikes < config.avgLikesMin) {
    reasons.push(`平均点赞 ${Math.round(creator.avgLikes).toLocaleString("zh-CN")} 低于下限 ${Math.round(config.avgLikesMin).toLocaleString("zh-CN")}`);
  }
  if (config.selectedContentTypes.length > 0 && typeOverlap(creator.accountTypes, config.selectedContentTypes).length === 0) {
    const current = creator.accountTypes.length > 0 ? creator.accountTypes.join("、") : "未填写";
    reasons.push(`账号类型（${current}）不在已选方向内`);
  }
  if (!format.ok && format.reason) reasons.push(format.reason);
  if (format.warning) warnings.push(format.warning);
  if (config.requireQuote && !creator.hasQuote) reasons.push("没有报价");
  if (config.requireCanOrder && !creator.canOrder) reasons.push("不可直接下单");

  const passed = reasons.length === 0;
  const breakdown = passed ? scoreBreakdown(creator, config, references, format.oralForScore) : emptyBreakdown();
  const score = passed ? combine(breakdown, config.weights) : 0;
  const audienceMatch = audienceScore(creator, config);

  return {
    creator,
    passed,
    unknownFormat: format.unknown,
    rejectReasons: reasons,
    warnings,
    score,
    breakdown,
    audienceMatch,
    audienceMatchLabel: audienceLabel(audienceMatch, config),
    styleMatch: breakdown.style,
    intentLevel: passed ? intentLabel(score, creator, config.intentRules) : "未入选",
    priorityLabel: passed ? tierLabel(score, config.priorityTiers) : "未通过",
    priorityRank: null,
    inRecommended: false,
    sizeBand: creator.followers <= config.smallAccountThreshold ? "小号" : "大号",
    verificationLabel: verificationLabel(creator.source),
    listRole: listRole(creator.source),
    contentFormDisplay: contentFormText(creator),
    oralShareLabel: oralText(creator.oralShare),
    quoteLabel: quoteText(creator.hasQuote),
  };
}

function emptyBreakdown(): ScoreBreakdown {
  return {
    followerFit: null,
    likes: null,
    contentType: null,
    format: null,
    audience: null,
    quote: null,
    style: null,
  };
}

function scoreBreakdown(
  creator: Creator,
  config: AppConfig,
  references: ReferenceAccount[],
  oralForScore: number | null,
): ScoreBreakdown {
  return {
    followerFit: followerScore(config),
    likes: likesScore(creator.avgLikes, config.avgLikesMin),
    contentType: contentTypeScore(creator, config.selectedContentTypes),
    format: config.requireSpokenLongform ? formatScore(creator, config, oralForScore) : null,
    audience: audienceScore(creator, config),
    quote: config.preferQuote ? quoteScore(creator) : null,
    style: styleScore(creator, references),
  };
}

function followerScore(config: AppConfig): number | null {
  if (config.followerMin == null && config.followerMax == null) return null;
  return 100;
}

function likesScore(avgLikes: number, min: number | null): number | null {
  if (min == null || min <= 0) return null;
  if (avgLikes < min) return 0;
  const ratio = avgLikes / min;
  const score = 70 + 30 * (1 - Math.exp(-(ratio - 1) / 2));
  return round1(clamp(score, 0, 100));
}

function contentTypeScore(creator: Creator, selected: string[]): number | null {
  if (selected.length === 0) return null;
  const overlap = typeOverlap(creator.accountTypes, selected);
  if (overlap.length === 0) return 0;
  return round1(70 + 30 * (overlap.length / selected.length));
}

function formatScore(creator: Creator, config: AppConfig, oralForScore: number | null): number {
  const oral = oralForScore ?? creator.oralShare ?? config.minOralShare;
  const oralPoints = clamp(oral * 100, 0, 100);
  const duration = creator.maxDurationSec ?? creator.medianDurationSec;
  let durationPoints = 70;
  if (duration != null && config.longformCutoffSec > 0) {
    durationPoints = clamp((duration / config.longformCutoffSec) * 60, 0, 100);
  } else if (creator.longformShare != null) {
    durationPoints = clamp(creator.longformShare * 100, 0, 100);
  }
  return round1(oralPoints * 0.65 + durationPoints * 0.35);
}

function quoteScore(creator: Creator): number {
  if (creator.hasQuote && creator.canOrder) return 100;
  if (creator.hasQuote) return 72;
  return 25;
}

function styleScore(creator: Creator, references: ReferenceAccount[]): number | null {
  if (references.length === 0) return null;
  let best = 0;
  for (const reference of references) {
    const tags = jaccard(creator.styleTags, reference.styleTags);
    const types = jaccard(creator.accountTypes, reference.accountTypes);
    best = Math.max(best, tags * 0.75 + types * 0.25);
  }
  return round1(best * 100);
}

function combine(breakdown: ScoreBreakdown, weights: ScoringWeights): number {
  let weighted = 0;
  let total = 0;
  for (const key of SCORE_KEYS) {
    const value = breakdown[key];
    const weight = weights[key];
    if (value == null || !(weight > 0)) continue;
    weighted += value * weight;
    total += weight;
  }
  if (total === 0) return 0;
  return round1(weighted / total);
}

type FormatAssessment = {
  ok: boolean;
  unknown: boolean;
  reason: string | null;
  warning: string | null;
  oralForScore: number | null;
};

function assessFormat(creator: Creator, config: AppConfig): FormatAssessment {
  if (!config.requireSpokenLongform) {
    return { ok: true, unknown: false, reason: null, warning: null, oralForScore: creator.oralShare };
  }
  if (isImageOnly(creator)) {
    return { ok: false, unknown: false, reason: "纯图文，没有口播长视频", warning: null, oralForScore: creator.oralShare };
  }
  const longform = hasLongform(creator, config.longformCutoffSec);
  if (longform === false) {
    return {
      ok: false,
      unknown: false,
      reason: `未见达到 ${config.longformCutoffSec} 秒的视频，不能算口播长视频`,
      warning: null,
      oralForScore: creator.oralShare,
    };
  }
  if (longform === null) {
    return {
      ok: false,
      unknown: true,
      reason: "缺少视频时长，无法确认存在口播长视频",
      warning: null,
      oralForScore: creator.oralShare,
    };
  }
  if (creator.oralShare == null) {
    const text = `${creator.contentForm} ${creator.accountTypes.join(" ")} ${creator.styleTags.join(" ")} ${creator.notes}`;
    if (/口播|对镜|出镜讲解/.test(text)) {
      return {
        ok: true,
        unknown: false,
        reason: null,
        warning: "口播占比未提供，已按内容描述暂计为口播，建议回表核对",
        oralForScore: config.minOralShare,
      };
    }
    return {
      ok: false,
      unknown: true,
      reason: "有较长视频，但缺少口播占比，无法确认口播出镜",
      warning: null,
      oralForScore: null,
    };
  }
  if (creator.oralShare + 1e-9 < config.minOralShare) {
    return {
      ok: false,
      unknown: false,
      reason: `口播占比 ${formatPercent(creator.oralShare)} 低于下限 ${formatPercent(config.minOralShare)}`,
      warning: null,
      oralForScore: creator.oralShare,
    };
  }
  return { ok: true, unknown: false, reason: null, warning: null, oralForScore: creator.oralShare };
}

function isImageOnly(creator: Creator): boolean {
  if (creator.imageTextOnly === true) return true;
  if (creator.imageTextOnly === false) return false;
  const form = creator.contentForm;
  return /纯图文|仅图文|图文笔记|图文为主/.test(form) && !/视频|口播/.test(form);
}

function hasLongform(creator: Creator, cutoff: number): boolean | null {
  if (creator.maxDurationSec != null) return creator.maxDurationSec + 1e-9 >= cutoff;
  if (creator.medianDurationSec != null) return creator.medianDurationSec + 1e-9 >= cutoff;
  if (creator.longformShare != null) return creator.longformShare > 0;
  const form = creator.contentForm;
  if (/纯短视频|全是短视频|全部为?短视频|仅短视频|短视频为主/.test(form) && !/长视频/.test(form)) return false;
  if (/长视频/.test(form)) return true;
  return null;
}

function audienceScore(creator: Creator, config: AppConfig): number | null {
  const parts: number[] = [];
  if (config.audienceAge.trim()) parts.push(ageScore(config.audienceAge, creator.audienceAge));
  if (config.audienceGender.trim()) parts.push(genderScore(config.audienceGender, creator.audienceGender));
  if (config.audienceSpending.trim()) parts.push(spendScore(config.audienceSpending, creator.audienceSpending));
  if (parts.length === 0) return null;
  return round1(parts.reduce((sum, value) => sum + value, 0) / parts.length);
}

function audienceLabel(score: number | null, config: AppConfig): string {
  const set = config.audienceAge.trim() || config.audienceGender.trim() || config.audienceSpending.trim();
  if (!set || score == null) return "未设条件";
  const band = score >= 80 ? "高" : score >= 60 ? "中" : "低";
  return `${Math.round(score)}（${band}）`;
}

function ageScore(preferred: string, actual: string): number {
  if (!actual.trim()) return 45;
  const left = ageRange(preferred);
  const right = ageRange(actual);
  if (!left || !right) return normToken(preferred) === normToken(actual) ? 100 : 20;
  const overlap = Math.max(0, Math.min(left[1], right[1]) - Math.max(left[0], right[0]));
  const span = Math.max(1, left[1] - left[0]);
  const ratio = overlap / span;
  if (ratio >= 0.6) return 100;
  if (ratio > 0) return 60;
  const gap = Math.max(left[0], right[0]) - Math.min(left[1], right[1]);
  return gap <= 5 ? 40 : 15;
}

function ageRange(label: string): [number, number] | null {
  const text = label.replace(/岁/g, "").replace(/\s/g, "");
  if (/50\+|50以上|中老年/.test(text)) return [50, 80];
  const match = text.match(/(\d+)\s*[-~到至]\s*(\d+)/);
  if (match) return [Number(match[1]), Number(match[2])];
  if (/学生|z世代/.test(text.toLowerCase())) return [18, 24];
  if (/青年/.test(text)) return [18, 30];
  return null;
}

function genderScore(preferred: string, actual: string): number {
  if (!actual.trim()) return 45;
  const left = genderBucket(preferred);
  const right = genderBucket(actual);
  if (left === "other" || right === "other") return normToken(preferred) === normToken(actual) ? 100 : 25;
  if (left === right) return 100;
  if (left === "balanced" || right === "balanced") return 60;
  return 15;
}

function genderBucket(value: string): "female" | "male" | "balanced" | "other" {
  const text = value.replace(/\s/g, "");
  if (/均衡|各半/.test(text)) return "balanced";
  if (/女/.test(text)) return "female";
  if (/男/.test(text)) return "male";
  return "other";
}

function spendScore(preferred: string, actual: string): number {
  if (!actual.trim()) return 45;
  const left = spendBucket(preferred);
  const right = spendBucket(actual);
  if (left === "other" || right === "other") return normToken(preferred) === normToken(actual) ? 100 : 25;
  if (left === right) return 100;
  if (
    (left === "low" && right === "mid") ||
    (left === "mid" && right === "low") ||
    (left === "mid" && right === "high") ||
    (left === "high" && right === "mid")
  ) {
    return 55;
  }
  return 15;
}

function spendBucket(value: string): "low" | "mid" | "high" | "other" {
  if (/低|下沉|价格敏感/.test(value)) return "low";
  if (/高|轻奢|品质/.test(value)) return "high";
  if (/中|大众/.test(value)) return "mid";
  return "other";
}

function intentLabel(score: number, creator: Creator, rules: IntentRule[]): string {
  const ordered = [...rules].sort((a, b) => {
    if (b.minScore !== a.minScore) return b.minScore - a.minScore;
    if (Number(b.requireCanOrder) !== Number(a.requireCanOrder)) {
      return Number(b.requireCanOrder) - Number(a.requireCanOrder);
    }
    return Number(b.requireQuote) - Number(a.requireQuote);
  });
  for (const rule of ordered) {
    if (score + 1e-9 < rule.minScore) continue;
    if (rule.requireQuote && !creator.hasQuote) continue;
    if (rule.requireCanOrder && !creator.canOrder) continue;
    return rule.label;
  }
  return "观望";
}

function tierLabel(score: number, tiers: PriorityTier[]): string {
  const ordered = [...tiers].sort((a, b) => b.minScore - a.minScore);
  for (const tier of ordered) {
    if (score + 1e-9 >= tier.minScore) return tier.label;
  }
  return ordered.length > 0 ? ordered[ordered.length - 1].label : "未分档";
}

function selectWithMix(passed: ScoredCreator[], config: AppConfig): { selected: ScoredCreator[]; mix: MixReport } {
  const target = config.targetCount;
  const threshold = config.smallAccountThreshold;
  const plan = plannedMix(target, config.smallAccountRatio);
  const wantSmall = plan.small;
  const wantLarge = plan.large;

  const small = passed.filter((item) => item.creator.followers <= threshold);
  const large = passed.filter((item) => item.creator.followers > threshold);
  const takeSmall = small.slice(0, wantSmall);
  const takeLarge = large.slice(0, wantLarge);
  const extraLarge = wantSmall - takeSmall.length > 0 ? large.slice(takeLarge.length, takeLarge.length + (wantSmall - takeSmall.length)) : [];
  const extraSmall = wantLarge - takeLarge.length > 0 ? small.slice(takeSmall.length, takeSmall.length + (wantLarge - takeLarge.length)) : [];
  const selected = [...takeSmall, ...extraSmall, ...takeLarge, ...extraLarge].sort(compareScore);

  const actualSmall = selected.filter((item) => item.creator.followers <= threshold).length;
  const actualLarge = selected.length - actualSmall;
  const smallShortfall = Math.max(0, wantSmall - actualSmall);
  const largeShortfall = Math.max(0, wantLarge - actualLarge);
  const met = selected.length === target && smallShortfall === 0 && largeShortfall === 0;
  const mix: MixReport = {
    targetCount: target,
    threshold,
    ratio: config.smallAccountRatio,
    passedCount: passed.length,
    requestedSmall: wantSmall,
    requestedLarge: wantLarge,
    actualSmall,
    actualLarge,
    smallShortfall,
    largeShortfall,
    selectedCount: selected.length,
    met,
    summary: mixSummary({
      target,
      threshold,
      ratio: config.smallAccountRatio,
      passedCount: passed.length,
      wantSmall,
      wantLarge,
      actualSmall,
      actualLarge,
      smallShortfall,
      largeShortfall,
      selectedCount: selected.length,
      met,
    }),
  };
  return { selected, mix };
}

function mixSummary(input: {
  target: number;
  threshold: number;
  ratio: number;
  passedCount: number;
  wantSmall: number;
  wantLarge: number;
  actualSmall: number;
  actualLarge: number;
  smallShortfall: number;
  largeShortfall: number;
  selectedCount: number;
  met: boolean;
}): string {
  const head = `小号指粉丝 ≤ ${formatFollowers(input.threshold)}。目标推荐 ${input.target} 人，小号占比 ${formatPercent(input.ratio)}，按人数四舍五入为小号 ${input.wantSmall} 人、大号 ${input.wantLarge} 人。`;
  if (input.passedCount === 0) {
    return `${head}没有达人通过当前硬性条件，配比未完全达成。`;
  }
  const body = `实际入选 ${input.selectedCount} 人，其中小号 ${input.actualSmall} 人、大号 ${input.actualLarge} 人。`;
  if (input.met) return `${head}${body}配比已满足。`;
  const gaps: string[] = [];
  if (input.smallShortfall > 0) gaps.push(`小号还差 ${input.smallShortfall} 人`);
  if (input.largeShortfall > 0) gaps.push(`大号还差 ${input.largeShortfall} 人`);
  let extra = gaps.join("，");
  if (input.selectedCount < input.target) {
    extra = `${extra ? `${extra}。` : ""}通过筛选的只有 ${input.passedCount} 人，少于目标 ${input.target} 人`;
  } else if (input.smallShortfall > 0 || input.largeShortfall > 0) {
    extra = `${extra}。不足的名额已用另一档里分数更高的达人补上`;
  }
  return `${head}${body}配比未完全达成。${extra}。`;
}

function compareScore(a: ScoredCreator, b: ScoredCreator): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.creator.avgLikes !== a.creator.avgLikes) return b.creator.avgLikes - a.creator.avgLikes;
  if (b.creator.followers !== a.creator.followers) return b.creator.followers - a.creator.followers;
  return a.creator.nickname.localeCompare(b.creator.nickname, "zh");
}

export function normToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function typeOverlap(creatorTypes: string[], selected: string[]): string[] {
  const owned = creatorTypes.map(normToken).filter(Boolean);
  return selected.filter((name) => {
    const token = normToken(name);
    if (!token) return false;
    return owned.some((item) => item === token || (token.length >= 2 && (item.includes(token) || token.includes(item))));
  });
}

function jaccard(left: string[], right: string[]): number {
  const a = new Set(left.map(normToken).filter(Boolean));
  const b = new Set(right.map(normToken).filter(Boolean));
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
