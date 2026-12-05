import { connection } from "next/server";
import { sanitizeConfig } from "@/lib/defaults";
import { loadState, saveState } from "@/lib/persist";
import { jsonError } from "@/lib/respond";
import type { AppConfig, Creator } from "@/lib/types";

export async function GET() {
  await connection();
  try {
    return Response.json(await loadState());
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  await connection();
  try {
    const body = (await request.json()) as { config?: AppConfig; pool?: Creator[] };
    const current = await loadState();
    const next = {
      config: body.config ? sanitizeConfig(body.config) : current.config,
      pool: Array.isArray(body.pool) ? body.pool : current.pool,
      updatedAt: new Date().toISOString(),
    };
    await saveState(next);
    return Response.json(next);
  } catch (error) {
    return jsonError(error);
  }
}
