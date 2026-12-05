import { describe, expect, it } from "vitest";
import { defaultConfig, sanitizeConfig } from "../lib/defaults";
import { sampleCreators } from "../lib/sample";
import { screenCreators } from "../lib/screen";
import { UNVERIFIED_LABEL, VERIFIED_LABEL } from "../lib/types";
import { makeCreator, testConfig } from "./helpers";

describe("screening rules", () => {
  it("filters by follower range and treats the threshold as 小号", () => {
    const config = testConfig({ followerMin: 10000, followerMax: 100000, smallAccountThreshold: 100000 });
    const result = screenCreators(
      [
        makeCreator({ nickname: "太小", followers: 9999 }),
        makeCreator({ nickname: "边界小号", followers: 100000 }),
        makeCreator({ nickname: "大一号", followers: 100001 }),
        makeCreator({ nickname: "太大", followers: 100001, avgLikes: 5000 }),
      ],
      { ...config, followerMax: 100000 },
    );
    const names = result.recommended.map((item) => item.creator.nickname);
    expect(names).toContain("边界小号");
    expect(names).not.toContain("太小");
    expect(names).not.toContain("大一号");
    expect(result.recommended.find((item) => item.creator.nickname === "边界小号")?.sizeBand).toBe("小号");
    expect(result.rejected.find((item) => item.creator.nickname === "太小")?.rejectReasons.join("")).toContain("低于下限");
  });

  it("keeps a 60/40 small-large mix when both bands have enough people", () => {
    const small = Array.from({ length: 10 }, (_, index) =>
      makeCreator({
        id: `s${index}`,
        nickname: `小${index}`,
        followers: 10000 + index,
        avgLikes: 1000 + index * 10,
      }),
    );
    const large = Array.from({ length: 10 }, (_, index) =>
      makeCreator({
        id: `l${index}`,
        nickname: `大${index}`,
        followers: 200000 + index,
        avgLikes: 5000 + index * 10,
      }),
    );
    const result = screenCreators([...small, ...large], testConfig({
      followerMin: 1000,
      followerMax: 500000,
      avgLikesMin: 1000,
      smallAccountThreshold: 100000,
      smallAccountRatio: 0.6,
      targetCount: 10,
    }));
    expect(result.mix.met).toBe(true);
    expect(result.mix.summary).toContain("配比已满足");
    expect(result.mix.requestedSmall).toBe(6);
    expect(result.mix.requestedLarge).toBe(4);
    expect(result.mix.actualSmall).toBe(6);
    expect(result.mix.actualLarge).toBe(4);
    expect(result.recommended).toHaveLength(10);
    expect(result.recommended[0]?.creator.nickname).toBe("大9");
    expect(result.recommended.filter((item) => item.sizeBand === "小号").map((item) => item.creator.nickname).sort()).toEqual(
      ["小4", "小5", "小6", "小7", "小8", "小9"],
    );
    expect(result.recommended[0]?.priorityRank).toBe(1);
    expect(result.recommended[1]?.priorityRank).toBe(2);
    expect(result.recommended.every((item, index) => index === 0 || item.score <= result.recommended[index - 1].score)).toBe(true);
  });

  it("explains when the mix cannot be met", () => {
    const small = [0, 1].map((index) => makeCreator({ nickname: `小${index}`, followers: 20000 + index, avgLikes: 1500 }));
    const large = Array.from({ length: 10 }, (_, index) =>
      makeCreator({ nickname: `大${index}`, followers: 180000 + index, avgLikes: 4000 + index }),
    );
    const short = screenCreators([...small, ...large], testConfig({
      smallAccountRatio: 0.6,
      targetCount: 10,
      smallAccountThreshold: 100000,
      followerMin: null,
      followerMax: null,
    }));
    expect(short.mix.met).toBe(false);
    expect(short.mix.actualSmall).toBe(2);
    expect(short.mix.actualLarge).toBe(8);
    expect(short.mix.summary).toContain("配比未完全达成");
    expect(short.mix.summary).toContain("小号还差 4 人");
    expect(short.mix.summary).toContain("另一档");

    const thin = screenCreators(
      [makeCreator({ nickname: "只一小", followers: 1000 }), makeCreator({ nickname: "只一大", followers: 200000 })],
      testConfig({ targetCount: 10, smallAccountRatio: 0.6, followerMin: null, followerMax: null }),
    );
    expect(thin.mix.met).toBe(false);
    expect(thin.mix.summary).toContain("少于目标");
    expect(thin.recommended).toHaveLength(2);
  });

  it("applies the likes threshold", () => {
    const result = screenCreators(
      [makeCreator({ nickname: "差一名", avgLikes: 999 }), makeCreator({ nickname: "刚好", avgLikes: 1000 })],
      testConfig({ avgLikesMin: 1000 }),
    );
    expect(result.recommended.map((item) => item.creator.nickname)).toEqual(["刚好"]);
    expect(result.rejected[0]?.rejectReasons.join("")).toContain("平均点赞");
  });

  it("filters multiple content types and keeps others out", () => {
    const result = screenCreators(
      [
        makeCreator({ nickname: "探店号", accountTypes: ["探店"] }),
        makeCreator({ nickname: "情侣号", accountTypes: ["情侣双人"] }),
        makeCreator({ nickname: "约会号", accountTypes: ["约会 vlog"] }),
        makeCreator({ nickname: "美妆号", accountTypes: ["美妆"] }),
      ],
      testConfig({ selectedContentTypes: ["探店", "情侣双人", "约会vlog"] }),
    );
    const names = result.recommended.map((item) => item.creator.nickname);
    expect(names).toEqual(expect.arrayContaining(["探店号", "情侣号", "约会号"]));
    expect(names).not.toContain("美妆号");
    expect(result.rejected.find((item) => item.creator.nickname === "美妆号")?.rejectReasons.join("")).toContain("不在已选方向");
  });

  it("rejects image-only and all-short accounts, including high oral share on short videos", () => {
    const result = screenCreators(
      [
        makeCreator({ nickname: "图文", imageTextOnly: true, contentForm: "纯图文", oralShare: 0, maxDurationSec: null }),
        makeCreator({ nickname: "短口播", maxDurationSec: 9, oralShare: 0.95, contentForm: "口播短视频" }),
        makeCreator({ nickname: "空镜", oralShare: 0.05, maxDurationSec: 80, contentForm: "空镜长视频" }),
        makeCreator({ nickname: "合格", oralShare: 0.4, maxDurationSec: 30 }),
        makeCreator({
          nickname: "文字图文",
          imageTextOnly: null,
          contentForm: "纯图文",
          maxDurationSec: null,
          medianDurationSec: null,
          oralShare: null,
        }),
      ],
      testConfig({ minOralShare: 0.3, longformCutoffSec: 20 }),
    );
    expect(result.recommended.map((item) => item.creator.nickname)).toEqual(["合格"]);
    expect(result.rejected.find((item) => item.creator.nickname === "图文")?.rejectReasons.join("")).toContain("纯图文");
    expect(result.rejected.find((item) => item.creator.nickname === "文字图文")?.rejectReasons.join("")).toContain("纯图文");
    expect(result.rejected.find((item) => item.creator.nickname === "短口播")?.rejectReasons.join("")).toContain("20 秒");
    expect(result.rejected.find((item) => item.creator.nickname === "空镜")?.rejectReasons.join("")).toContain("口播占比");
  });

  it("uses the configured long-form cutoff and longform share", () => {
    const people = [
      makeCreator({ nickname: "十九秒", maxDurationSec: 19, oralShare: 0.8 }),
      makeCreator({ nickname: "二十秒", maxDurationSec: 20, oralShare: 0.8 }),
      makeCreator({ nickname: "只有占比", maxDurationSec: null, medianDurationSec: null, longformShare: 0.4, oralShare: 0.5 }),
      makeCreator({ nickname: "占比为零", maxDurationSec: null, medianDurationSec: null, longformShare: 0, oralShare: 0.8 }),
    ];
    const at20 = screenCreators(people, testConfig({ longformCutoffSec: 20 }));
    expect(at20.recommended.map((item) => item.creator.nickname).sort()).toEqual(["二十秒", "只有占比"]);
    const at15 = screenCreators(people.slice(0, 2), testConfig({ longformCutoffSec: 15 }));
    expect(at15.recommended.map((item) => item.creator.nickname).sort()).toEqual(["十九秒", "二十秒"].sort());
    const off = screenCreators(
      [makeCreator({ nickname: "图文也能过", imageTextOnly: true, contentForm: "纯图文" })],
      testConfig({ requireSpokenLongform: false }),
    );
    expect(off.recommended).toHaveLength(1);
  });

  it("does not filter on blank audience preferences, and only nudges score when set", () => {
    const female = makeCreator({ nickname: "女性向", audienceGender: "女性为主", audienceAge: "18-23" });
    const male = makeCreator({ nickname: "男性向", audienceGender: "男性为主", audienceAge: "41-50" });
    const blank = screenCreators([female, male], testConfig());
    expect(blank.recommended).toHaveLength(2);
    expect(blank.recommended[0]?.score).toBe(blank.recommended[1]?.score);
    expect(blank.recommended[0]?.audienceMatchLabel).toBe("未设条件");

    const preferFemale = screenCreators([male, female], testConfig({ audienceGender: "女性为主", audienceAge: "" }));
    expect(preferFemale.recommended).toHaveLength(2);
    expect(preferFemale.recommended[0]?.creator.nickname).toBe("女性向");
    expect(preferFemale.recommended[0]?.score).toBeGreaterThan(preferFemale.recommended[1]?.score ?? 0);
    expect(preferFemale.recommended[0]?.audienceMatchLabel).toContain("高");
  });

  it("prefers quoted, orderable accounts only when that preference is on", () => {
    const quoted = makeCreator({ nickname: "有报价", hasQuote: true, canOrder: true });
    const bare = makeCreator({ nickname: "无报价", hasQuote: false, canOrder: false, quoteAmount: null });
    const off = screenCreators([bare, quoted], testConfig({ preferQuote: false }));
    expect(off.recommended[0]?.score).toBe(off.recommended[1]?.score);
    const on = screenCreators([bare, quoted], testConfig({ preferQuote: true }));
    expect(on.recommended[0]?.creator.nickname).toBe("有报价");
    expect(on.recommended[0]?.score).toBeGreaterThan(on.recommended[1]?.score ?? 0);

    const required = screenCreators([bare, quoted], testConfig({ requireQuote: true, preferQuote: false }));
    expect(required.recommended.map((item) => item.creator.nickname)).toEqual(["有报价"]);
    expect(required.rejected[0]?.rejectReasons.join("")).toContain("没有报价");
  });

  it("ranks creators closer to the reference accounts higher", () => {
    const close = makeCreator({
      nickname: "像对标",
      accountTypes: ["情侣双人"],
      styleTags: ["城市情侣", "日常", "口播", "生活方式"],
    });
    const far = makeCreator({
      nickname: "不像",
      accountTypes: ["情侣双人"],
      styleTags: ["数码", "参数", "开箱"],
    });
    const references = defaultConfig().references.filter((item) => item.id === "r1");
    const result = screenCreators([far, close], testConfig({
      selectedContentTypes: ["情侣双人"],
      references,
      selectedReferenceIds: ["r1"],
      weights: { style: 30 },
    }));
    expect(result.recommended[0]?.creator.nickname).toBe("像对标");
    expect(result.recommended[0]?.styleMatch ?? 0).toBeGreaterThan(result.recommended[1]?.styleMatch ?? 0);

    const ignored = screenCreators([far, close], testConfig({
      selectedContentTypes: ["情侣双人"],
      references,
      selectedReferenceIds: ["r1"],
      weights: { style: 0 },
    }));
    expect(ignored.recommended[0]?.score).toBe(ignored.recommended[1]?.score);
  });

  it("assigns priority tiers from score and keeps public rows unverified", () => {
    const low = makeCreator({ nickname: "刚过线", avgLikes: 1000 });
    const high = makeCreator({ nickname: "很高", avgLikes: 20000 });
    const publicRow = makeCreator({ nickname: "公开号", source: "public", avgLikes: 3000 });
    const result = screenCreators([low, publicRow, high], testConfig({
      weights: {
        followerFit: 0,
        likes: 1,
        contentType: 0,
        format: 0,
        audience: 0,
        quote: 0,
        style: 0,
      },
      priorityTiers: [
        { minScore: 85, label: "P1 优先" },
        { minScore: 70, label: "P2 推荐" },
        { minScore: 0, label: "P3 备选" },
      ],
    }));
    expect(result.recommended[0]?.creator.nickname).toBe("很高");
    expect(result.recommended[0]?.priorityLabel).toBe("P1 优先");
    expect(result.recommended.find((item) => item.creator.nickname === "刚过线")?.priorityLabel).toBe("P2 推荐");
    const publicItem = result.recommended.find((item) => item.creator.nickname === "公开号");
    expect(publicItem?.verificationLabel).toBe("未核验，需回星图二次确认");
    expect(publicItem?.listRole).toBe("风格候选，非确认人选");
    expect(result.recommended.find((item) => item.creator.nickname === "很高")?.verificationLabel).toBe(VERIFIED_LABEL);
  });

  it("runs the sample pool through the starter rules", () => {
    const result = screenCreators(sampleCreators(), defaultConfig());
    expect(result.mix.met).toBe(true);
    expect(result.recommended).toHaveLength(12);
    expect(result.mix.requestedSmall).toBe(7);
    expect(result.mix.requestedLarge).toBe(5);
    expect(result.recommended[0]?.creator.nickname).toBe("测评官老周");
    expect(result.mix.summary).toContain("配比已满足");
    const rejectedNames = result.rejected.map((item) => item.creator.nickname);
    expect(rejectedNames).toEqual(expect.arrayContaining(["图文食谱", "三秒探店", "口播很短", "十九秒账号", "美妆天天说", "低口播长视频"]));
    const everyone = [...result.recommended, ...result.waitlist, ...result.rejected];
    const publicRows = everyone.filter((item) => item.creator.source === "public");
    expect(publicRows.length).toBeGreaterThan(0);
    for (const item of everyone) {
      if (item.creator.source === "public") {
        expect(item.verificationLabel).toBe(UNVERIFIED_LABEL);
        expect(item.verificationLabel).toBe("未核验，需回星图二次确认");
      } else {
        expect(item.verificationLabel).not.toBe("未核验，需回星图二次确认");
        expect(item.verificationLabel).toBe("已核验（星图）");
      }
    }
  });

  it("swaps an inverted follower range instead of returning nobody", () => {
    const config = sanitizeConfig({ followerMin: 80000, followerMax: 10000 });
    expect(config.followerMin).toBe(10000);
    expect(config.followerMax).toBe(80000);
  });

  it("keeps starter thresholds when fields are omitted, and still allows clearing them", () => {
    const config = sanitizeConfig(null);
    expect(config.followerMin).toBe(5000);
    expect(config.followerMax).toBe(800000);
    expect(config.avgLikesMin).toBe(1000);
    const cleared = sanitizeConfig({ followerMin: null, avgLikesMin: null });
    expect(cleared.followerMin).toBeNull();
    expect(cleared.avgLikesMin).toBeNull();
    expect(cleared.followerMax).toBe(800000);
  });
});
