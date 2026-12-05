import { UserInputError } from "./parse";

export function jsonError(error: unknown): Response {
  if (error instanceof UserInputError) {
    return Response.json({ error: error.message }, { status: 400 });
  }
  const message = error instanceof Error && error.message ? error.message : "处理失败";
  return Response.json({ error: message }, { status: 500 });
}

export function attachment(body: BodyInit, filename: string, contentType: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
