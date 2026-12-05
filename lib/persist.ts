import fs from "fs/promises";
import path from "path";
import { sanitizeConfig } from "./defaults";
import { sampleCreators } from "./sample";
import type { AppConfig, Creator, ScreenResult } from "./types";

export type AppState = {
  config: AppConfig;
  pool: Creator[];
  updatedAt: string;
};

function paths(root: string) {
  return {
    dir: path.join(root, "data"),
    state: path.join(root, "data", "state.json"),
    result: path.join(root, "data", "last-result.json"),
  };
}

export async function loadState(root = process.cwd()): Promise<AppState> {
  const file = paths(root).state;
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      config: sanitizeConfig(parsed.config),
      pool: Array.isArray(parsed.pool) ? parsed.pool : [],
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return seedState();
  }
}

export function seedState(): AppState {
  return {
    config: sanitizeConfig(null),
    pool: sampleCreators(),
    updatedAt: new Date().toISOString(),
  };
}

export async function saveState(state: AppState, root = process.cwd()): Promise<void> {
  const next: AppState = {
    config: sanitizeConfig(state.config),
    pool: state.pool,
    updatedAt: new Date().toISOString(),
  };
  await writeJson(paths(root).state, next, root);
}

export async function saveResult(result: ScreenResult, root = process.cwd()): Promise<void> {
  await writeJson(paths(root).result, result, root);
}

export async function loadResult(root = process.cwd()): Promise<ScreenResult | null> {
  try {
    const raw = await fs.readFile(paths(root).result, "utf8");
    return JSON.parse(raw) as ScreenResult;
  } catch {
    return null;
  }
}

async function writeJson(file: string, value: unknown, root: string): Promise<void> {
  const { dir } = paths(root);
  await fs.mkdir(dir, { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(temp, file);
}
