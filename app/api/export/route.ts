import { connection } from "next/server";
import { buildCsv, buildResultWorkbook } from "@/lib/export";
import { UserInputError } from "@/lib/parse";
import { attachment, jsonError } from "@/lib/respond";
import type { ScreenResult } from "@/lib/types";

export async function POST(request: Request) {
  await connection();
  try {
    const body = (await request.json()) as { format?: string; result?: ScreenResult };
    if (!body.result || !Array.isArray(body.result.recommended) || !body.result.mix) {
      throw new UserInputError("还没有可导出的筛选结果。请先开始筛选。");
    }
    if (body.format === "csv") {
      return attachment(buildCsv(body.result), "择达推荐名单.csv", "text/csv; charset=utf-8");
    }
    const file = await buildResultWorkbook(body.result);
    return attachment(
      new Uint8Array(file),
      "择达推荐名单.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  } catch (error) {
    return jsonError(error);
  }
}
