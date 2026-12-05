import { connection } from "next/server";
import { sanitizeConfig } from "@/lib/defaults";
import { buildConfigWorkbook, buildPoolWorkbook } from "@/lib/export";
import { loadState } from "@/lib/persist";
import { sampleCreators } from "@/lib/sample";
import { attachment, jsonError } from "@/lib/respond";
import type { AppConfig } from "@/lib/types";

export async function POST(request: Request) {
  await connection();
  try {
    const body = (await request.json().catch(() => ({}))) as { kind?: string; config?: AppConfig };
    if (body.kind === "config") {
      const current = body.config ? sanitizeConfig(body.config) : (await loadState()).config;
      const file = await buildConfigWorkbook(current);
      return attachment(
        new Uint8Array(file),
        "择达规则表.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
    }
    const file = await buildPoolWorkbook(sampleCreators());
    return attachment(
      new Uint8Array(file),
      "择达示例达人池.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  } catch (error) {
    return jsonError(error);
  }
}
