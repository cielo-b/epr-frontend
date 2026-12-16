"use client";

import type { ReactNode } from "react";
import { cn } from "./cn";

/** Underlined tabs for switching views within one page. */
export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: ReactNode; count?: number }[];
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("scrollbar-thin flex gap-6 overflow-x-auto border-b border-line", className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn(
              "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 py-2.5 text-base transition-colors",
              active ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink",
            )}
          >
            {it.label}
            {it.count !== undefined && (
              <span className={cn("figures rounded-full px-1.5 text-sm", active ? "bg-brand-tint text-brand" : "bg-line-soft text-ink-2")}>
                {it.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Two to four options shown side by side (e.g. calendar / list). */
export function Segmented<T extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: ReactNode; icon?: ReactNode }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-control border border-line bg-surface p-0.5">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="radio"
          aria-checked={it.value === value}
          onClick={() => onChange(it.value)}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-[4px] px-3 text-sm transition-colors",
            it.value === value ? "bg-brand text-on-brand" : "text-ink-2 hover:text-ink",
          )}
        >
          {it.icon}
          {it.label}
        </button>
      ))}
    </div>
  );
}
