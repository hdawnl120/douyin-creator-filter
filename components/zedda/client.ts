import type { AppConfig, Creator, ScreenResult } from "@/lib/types";

export type SavedState = {
  config: AppConfig;
  pool: Creator[];
  updatedAt?: string;
  warnings?: string[];
  summary?: string;
  recognizedColumns?: string[];
};

export type ImportMode = "xingtu" | "open" | "config";

async function readBody<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: { error?: string } | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as { error?: string };
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    throw new Error(data?.error || `请求失败（${response.status}）`);
  }
  return data as T;
}

export async function getState(): Promise<SavedState> {
  return readBody(await fetch("/api/state", { cache: "no-store" }));
}

export async function saveState(config: AppConfig, pool: Creator[]): Promise<SavedState> {
  return readBody(
    await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config, pool }),
    }),
  );
}

export async function runScreen(config: AppConfig, pool: Creator[]): Promise<{ config: AppConfig; result: ScreenResult }> {
  return readBody(
    await fetch("/api/screen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config, pool }),
    }),
  );
}

export async function loadSample(resetConfig = false): Promise<SavedState> {
  return readBody(
    await fetch("/api/sample", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetConfig }),
    }),
  );
}

export async function importFile(file: File, mode: ImportMode): Promise<SavedState> {
  const form = new FormData();
  form.set("file", file);
  form.set("mode", mode);
  return readBody(await fetch("/api/import", { method: "POST", body: form }));
}

export async function downloadJson(path: string, body: unknown, filename: string): Promise<void> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) await readBody(response);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
