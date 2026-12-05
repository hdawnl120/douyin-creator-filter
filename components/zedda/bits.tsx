"use client";

import { cn } from "cn";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { UNVERIFIED_LABEL } from "@/lib/types";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="text-xs leading-5 text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function NativeSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-8 w-full rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export function SectionTitle({ index, title, children }: { index: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h3 className="flex items-baseline gap-2 text-sm font-semibold">
        <span className="font-mono text-xs text-primary">{index}</span>
        {title}
      </h3>
      {children}
    </div>
  );
}

export function VerifyBadge({ label }: { label: string }) {
  const unverified = label === UNVERIFIED_LABEL;
  return (
    <span
      className={cn(
        "inline-flex max-w-full rounded-full px-2 py-0.5 text-xs leading-5 font-medium",
        unverified ? "bg-amber-100 text-amber-950" : "bg-emerald-100 text-emerald-950",
      )}
    >
      {label}
    </span>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "ok" | "warn" | "danger"; children: ReactNode }) {
  const toneClass = {
    info: "border-border bg-card",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-950",
    warn: "border-amber-200 bg-amber-50 text-amber-950",
    danger: "border-red-200 bg-red-50 text-red-950",
  }[tone];
  return <div className={cn("rounded-lg border px-3 py-2 text-sm leading-6", toneClass)}>{children}</div>;
}
