/** 公开渠道行必须使用这句，不能改写成别的说法。 */
export const UNVERIFIED_LABEL = "未核验，需回星图二次确认";

export const VERIFIED_LABEL = "已核验（星图）";

export const FORMAL_ROLE = "星图正式候选";

export const PUBLIC_ROLE = "风格候选，非确认人选";

export type DataSource = "xingtu" | "public";

export type Creator = {
  id: string;
  externalId: string;
  nickname: string;
  followers: number;
  avgLikes: number;
  accountTypes: string[];
  contentForm: string;
  /** 0–1. Null means the sheet did not say. */
  oralShare: number | null;
  medianDurationSec: number | null;
  maxDurationSec: number | null;
  /** Share of videos at or above the long-form cutoff, when the sheet provides it. */
  longformShare: number | null;
  imageTextOnly: boolean | null;
  audienceAge: string;
  audienceGender: string;
  audienceSpending: string;
  hasQuote: boolean;
  quoteAmount: number | null;
  canOrder: boolean;
  styleTags: string[];
  notes: string;
  source: DataSource;
};

export type ScoringWeights = {
  followerFit: number;
  likes: number;
  contentType: number;
  format: number;
  audience: number;
  quote: number;
  style: number;
};

export type ContentTypeOption = {
  name: string;
  enabled: boolean;
};

export type PriorityTier = {
  minScore: number;
  label: string;
};

export type IntentRule = {
  minScore: number;
  requireQuote: boolean;
  requireCanOrder: boolean;
  label: string;
};

export type ReferenceAccount = {
  id: string;
  nickname: string;
  accountTypes: string[];
  styleTags: string[];
  notes: string;
};

export type AppConfig = {
  version: 1;
  followerMin: number | null;
  followerMax: number | null;
  smallAccountThreshold: number;
  /** 0–1. 0.6 means 60% of the recommended set should be small accounts. */
  smallAccountRatio: number;
  targetCount: number;
  avgLikesMin: number | null;
  contentTypes: ContentTypeOption[];
  selectedContentTypes: string[];
  longformCutoffSec: number;
  /** 0–1. */
  minOralShare: number;
  requireSpokenLongform: boolean;
  audienceAge: string;
  audienceGender: string;
  audienceSpending: string;
  preferQuote: boolean;
  requireQuote: boolean;
  requireCanOrder: boolean;
  weights: ScoringWeights;
  priorityTiers: PriorityTier[];
  intentRules: IntentRule[];
  references: ReferenceAccount[];
  selectedReferenceIds: string[];
  ageOptions: string[];
  genderOptions: string[];
  spendingOptions: string[];
};

export type ScoreKey = keyof ScoringWeights;

export type ScoreBreakdown = Record<ScoreKey, number | null>;

export type ScoredCreator = {
  creator: Creator;
  passed: boolean;
  unknownFormat: boolean;
  rejectReasons: string[];
  warnings: string[];
  score: number;
  breakdown: ScoreBreakdown;
  audienceMatch: number | null;
  audienceMatchLabel: string;
  styleMatch: number | null;
  intentLevel: string;
  priorityLabel: string;
  priorityRank: number | null;
  inRecommended: boolean;
  sizeBand: "小号" | "大号";
  verificationLabel: string;
  listRole: string;
  contentFormDisplay: string;
  oralShareLabel: string;
  quoteLabel: string;
};

export type MixReport = {
  targetCount: number;
  threshold: number;
  ratio: number;
  passedCount: number;
  requestedSmall: number;
  requestedLarge: number;
  actualSmall: number;
  actualLarge: number;
  smallShortfall: number;
  largeShortfall: number;
  selectedCount: number;
  met: boolean;
  summary: string;
};

export type ScreenResult = {
  recommended: ScoredCreator[];
  waitlist: ScoredCreator[];
  rejected: ScoredCreator[];
  mix: MixReport;
  generatedAt: string;
};

export type ImportMode = "xingtu" | "open";

export type ParsePoolResult = {
  creators: Creator[];
  warnings: string[];
  recognizedColumns: string[];
};

export function verificationLabel(source: DataSource): string {
  return source === "public" ? UNVERIFIED_LABEL : VERIFIED_LABEL;
}

export function listRole(source: DataSource): string {
  return source === "public" ? PUBLIC_ROLE : FORMAL_ROLE;
}

export function sourceLabel(source: DataSource): string {
  return source === "public" ? "公开渠道" : "巨量星图";
}
