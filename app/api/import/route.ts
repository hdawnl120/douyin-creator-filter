import { connection } from "next/server";
import { sanitizeConfig } from "@/lib/defaults";
import { parseConfigFile, parsePoolFile, UserInputError } from "@/lib/parse";
import { loadState, saveState } from "@/lib/persist";
import { jsonError } from "@/lib/respond";
import type { ImportMode } from "@/lib/types";

export async function POST(request: Request) {
  await connection();
  try {
    const form = await request.formData();
    const file = form.get("file");
    const modeValue = String(form.get("mode") ?? "xingtu");
    if (!(file instanceof File)) throw new UserInputError("没有收到文件。");
    if (file.size > 12 * 1024 * 1024) throw new UserInputError("文件超过 12MB。");
    const data = Buffer.from(await file.arrayBuffer());
    const current = await loadState();
    if (modeValue === "config") {
      const config = await parseConfigFile(data, file.name, current.config);
      const next = { config, pool: current.pool, updatedAt: new Date().toISOString() };
      await saveState(next);
      return Response.json({
        ...next,
        warnings: [],
        summary: "已导入规则表，并覆盖当前条件、权重、对标账号和档位。",
      });
    }
    const mode: ImportMode = modeValue === "open" ? "open" : "xingtu";
    const parsed = await parsePoolFile(data, file.name, mode);
    const next = {
      config: sanitizeConfig(current.config),
      pool: parsed.creators,
      updatedAt: new Date().toISOString(),
    };
    await saveState(next);
    const verified = parsed.creators.filter((item) => item.source === "xingtu").length;
    const open = parsed.creators.length - verified;
    return Response.json({
      ...next,
      warnings: parsed.warnings,
      recognizedColumns: parsed.recognizedColumns,
      summary: `导入 ${parsed.creators.length} 位达人：星图 ${verified} 位，公开渠道 ${open} 位。识别到列：${parsed.recognizedColumns.join("、") || "无"}。`,
    });
  } catch (error) {
    return jsonError(error);
  }
}
