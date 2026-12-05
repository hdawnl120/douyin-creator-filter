import { defaultConfig, sanitizeConfig } from "../lib/defaults";
import type { AppConfig, Creator, ScoringWeights } from "../lib/types";

type TestConfigInput = Omit<Partial<AppConfig>, "weights"> & {
  weights?: Partial<ScoringWeights>;
};

export function makeCreator(over: Partial<Creator> & { nickname: string }): Creator {
  const hasQuote = over.hasQuote ?? true;
  return {
    id: over.id ?? over.nickname,
    externalId: over.externalId ?? "",
    nickname: over.nickname,
    followers: over.followers ?? 50000,
    avgLikes: over.avgLikes ?? 2000,
    accountTypes: over.accountTypes ?? ["探店"],
    contentForm: over.contentForm ?? "口播长视频",
    oralShare: over.oralShare === undefined ? 0.6 : over.oralShare,
    medianDurationSec: over.medianDurationSec === undefined ? 40 : over.medianDurationSec,
    maxDurationSec: over.maxDurationSec === undefined ? 50 : over.maxDurationSec,
    longformShare: over.longformShare === undefined ? null : over.longformShare,
    imageTextOnly: over.imageTextOnly === undefined ? false : over.imageTextOnly,
    audienceAge: over.audienceAge ?? "24-30",
    audienceGender: over.audienceGender ?? "女性为主",
    audienceSpending: over.audienceSpending ?? "中等",
    hasQuote,
    quoteAmount: over.quoteAmount === undefined ? (hasQuote ? 6000 : null) : over.quoteAmount,
    canOrder: over.canOrder ?? true,
    styleTags: over.styleTags ?? ["口播"],
    notes: over.notes ?? "",
    source: over.source ?? "xingtu",
  };
}

/** Isolated rules: no reference match and no quote preference unless a test turns them on. */
export function testConfig(partial: TestConfigInput = {}): AppConfig {
  const base = defaultConfig();
  const { weights, ...rest } = partial;
  return sanitizeConfig({
    ...base,
    preferQuote: false,
    audienceAge: "",
    audienceGender: "",
    audienceSpending: "",
    selectedContentTypes: ["探店"],
    selectedReferenceIds: [],
    ...rest,
    weights: { ...base.weights, ...weights },
  });
}
