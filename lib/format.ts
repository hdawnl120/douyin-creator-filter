import type { Creator } from "./types";

export function formatFollowers(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const sign = n < 0 ? "-" : "";
  const value = Math.abs(n);
  if (value >= 100000000) {
    return `${sign}${trimNumber(value / 100000000)}亿`;
  }
  if (value >= 10000) {
    return `${sign}${trimNumber(value / 10000)}万`;
  }
  return `${sign}${Math.round(value).toLocaleString("zh-CN")}`;
}

export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return Math.round(n).toLocaleString("zh-CN");
}

export function formatPercent(ratio: number, digits = 0): string {
  if (!Number.isFinite(ratio)) return "—";
  return `${trimNumber(ratio * 100, digits)}%`;
}

export function formatYuan(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `¥${Math.round(n).toLocaleString("zh-CN")}`;
}

export function contentFormText(creator: Creator): string {
  if (creator.contentForm.trim()) return creator.contentForm.trim();
  if (creator.imageTextOnly) return "纯图文";
  const duration = creator.maxDurationSec ?? creator.medianDurationSec;
  if (duration != null) return `视频（最长 ${Math.round(duration)} 秒）`;
  return "未填写";
}

export function oralText(share: number | null): string {
  if (share == null) return "—";
  const digits = share > 0 && share < 0.1 ? 1 : 0;
  return formatPercent(share, digits);
}

export function quoteText(hasQuote: boolean): string {
  return hasQuote ? "有" : "无";
}

function trimNumber(value: number, digits?: number): string {
  const places = digits ?? (value >= 100 ? 0 : value >= 10 ? 1 : 2);
  return value
    .toFixed(places)
    .replace(/\.0+$/, "")
    .replace(/(\.\d)0$/, "$1");
}
