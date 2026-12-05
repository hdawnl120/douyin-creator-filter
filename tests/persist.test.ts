import fs from "fs/promises";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../lib/defaults";
import { loadState, saveState } from "../lib/persist";
import { makeCreator } from "./helpers";

describe("local persistence", () => {
  it("stores the last config and pool under data/", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zeda-"));
    const config = defaultConfig();
    config.avgLikesMin = 4321;
    config.audienceGender = "女性为主";
    const pool = [makeCreator({ nickname: "记住我", followers: 12345 })];
    await saveState({ config, pool, updatedAt: "" }, root);
    const loaded = await loadState(root);
    expect(loaded.config.avgLikesMin).toBe(4321);
    expect(loaded.config.audienceGender).toBe("女性为主");
    expect(loaded.pool[0]?.nickname).toBe("记住我");
    expect(loaded.pool[0]?.followers).toBe(12345);
    const missing = await loadState(path.join(root, "empty"));
    expect(missing.pool.length).toBeGreaterThan(0);
    expect(missing.config.smallAccountRatio).toBeCloseTo(0.6);
  });
});
