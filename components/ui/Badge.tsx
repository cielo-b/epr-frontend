import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "brand" | "ok" | "warn" | "bad" | "gold";

const tones: Record<Tone, string> = {
  neutral: "bg-line-soft text-ink-2",
  brand: "bg-brand-tint text-brand",
  ok: "bg-brand-tint text-brand",
  warn: "bg-warn-tint text-warn",
  bad: "bg-bad-tint text-bad",
  gold: "bg-gold-tint text-[#7A560F]",
};

/** Short status or category label. Sentence case, never all caps. */
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

/** One colour per meaning, whatever the record type. */
const STATUS_TONE: Record<string, Tone> = {
  active: "ok",
  approved: "ok",
  paid: "ok",
  completed: "ok",
  received: "warn",
  refused: "bad",
  confirmed: "ok",
  success: "ok",
  in_progress: "brand",
  scheduled: "brand",
  ongoing: "brand",
  pending: "warn",
  on_leave: "warn",
  postponed: "warn",
  draft: "warn",
  inactive: "neutral",
  retired: "neutral",
  transferred: "neutral",
  deceased: "neutral",
  rejected: "bad",
  cancelled: "bad",
  failure: "bad",
  suspended: "bad",
};

export function statusTone(value?: string | null): Tone {
  return (value && STATUS_TONE[value.toLowerCase()]) || "neutral";
}

/** Initials in a circle, for people without a photo. */
export function Avatar({ name, src, size = "md", className }: { name?: string; src?: string | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const initials = (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const dim = size === "sm" ? "h-7 w-7 text-xs" : size === "lg" ? "h-14 w-14 text-md" : "h-9 w-9 text-sm";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn("shrink-0 rounded-full object-cover", dim, className)} />;
  }
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-brand-tint font-medium text-brand", dim, className)}>
      {initials || "·"}
    </span>
  );
}
