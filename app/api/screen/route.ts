import { connection } from "next/server";
import { sanitizeConfig } from "@/lib/defaults";
import { loadState, saveResult, saveState } from "@/lib/persist";
import { jsonError } from "@/lib/respond";
import { screenCreators } from "@/lib/screen";
import type { AppConfig, Creator } from "@/lib/types";

export async function POST(request: Request) {
  await connection();
  try {
    const body = (await request.json()) as { config?: AppConfig; pool?: Creator[] };
    const current = await loadState();
    const config = sanitizeConfig(body.config ?? current.config);
    const pool = Array.isArray(body.pool) ? body.pool : current.pool;
    const result = screenCreators(pool, config);
    await saveState({ config, pool, updatedAt: new Date().toISOString() });
    await saveResult(result);
    return Response.json({ config, result });
  } catch (error) {
    return jsonError(error);
  }
}
