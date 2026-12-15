import type { ReactNode } from "react";
import { cn } from "./cn";

const tones = {
  bad: "border-bad/20 bg-bad-tint text-bad",
  ok: "border-brand/20 bg-brand-tint text-brand",
  warn: "border-warn/25 bg-warn-tint text-ink",
  info: "border-line bg-paper text-ink-2",
};

/** Inline message inside a form or panel: errors, confirmations, things to check. */
export function Notice({ tone = "bad", children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={cn("rounded-control border px-3 py-2.5 text-base", tones[tone], className)}>
      {children}
    </div>
  );
}
