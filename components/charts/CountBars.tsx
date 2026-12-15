"use client";

import { fmtNum } from "@/lib/i18n";

/** A count per label, drawn as thin bars with the value at the tip. */
export function CountBars({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm" title={`${r.label}: ${fmtNum(r.count)}`}>
          <span className="truncate text-ink-2">{r.label}</span>
          <span className="flex items-center gap-2">
            <span className="h-3 rounded-r-[4px] bg-brand-500" style={{ width: `${Math.max(2, (r.count / max) * 85)}%` }} aria-hidden />
            <span className="figures text-ink">{fmtNum(r.count)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
