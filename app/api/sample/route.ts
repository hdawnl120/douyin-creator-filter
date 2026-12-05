import { connection } from "next/server";
import { sanitizeConfig } from "@/lib/defaults";
import { loadState, saveState } from "@/lib/persist";
import { jsonError } from "@/lib/respond";
import { sampleCreators } from "@/lib/sample";

export async function POST(request: Request) {
  await connection();
  try {
    const body = (await request.json().catch(() => ({}))) as { resetConfig?: boolean };
    const current = await loadState();
    const next = {
      config: body.resetConfig ? sanitizeConfig(null) : current.config,
      pool: sampleCreators(),
      updatedAt: new Date().toISOString(),
    };
    await saveState(next);
    return Response.json(next);
  } catch (error) {
    return jsonError(error);
  }
}
