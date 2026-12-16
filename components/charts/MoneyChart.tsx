"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Segmented, TBody, THead, Table, Td, Th, Tr } from "@/components/ui";
import { fmtMoney, getLang, t } from "@/lib/i18n";
import { monthName } from "@/lib/i18n/core";

export interface MonthRow {
  month: string; // ISO date of the first day of the month
  income: number;
  expense: number;
}

/**
 * Chart series colours. Validated with the dataviz palette check (lightness, chroma,
 * colour-blind separation, contrast on white): the brand green and gold are too dark
 * and too close for marks, so the chart uses lighter steps of the same two hues.
 */
// Theme colours, so the chart follows light and dark mode.
const SERIES = { income: "rgb(var(--c-brand-500))", expense: "rgb(var(--c-gold))" } as const;

const label = (iso: string) => {
  const d = new Date(iso);
  const m = monthName(d.getUTCMonth(), getLang());
  return `${getLang() === "rw" ? m : m.slice(0, 3)} ${d.getUTCFullYear()}`;
};

const compact = (n: number) =>
  new Intl.NumberFormat(getLang() === "rw" ? "en" : getLang(), { notation: "compact", maximumFractionDigits: 1 }).format(n);

function Legend() {
  return (
    <div className="flex items-center gap-5 text-sm text-ink-2">
      {(["income", "expense"] as const).map((k) => (
        <span key={k} className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: SERIES[k] }} aria-hidden />
          {k === "income" ? t("dashboard.received") : t("dashboard.spent")}
        </span>
      ))}
    </div>
  );
}

function Tip({ active, payload, label: l }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-control border border-line bg-surface px-3 py-2 text-sm shadow-pop">
      <div className="mb-1 font-medium text-ink">{l && label(l)}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-ink-2">
          <span className="h-2 w-2 rounded-[2px]" style={{ background: SERIES[p.dataKey as keyof typeof SERIES] }} aria-hidden />
          <span className="flex-1">{p.dataKey === "income" ? t("dashboard.received") : t("dashboard.spent")}</span>
          <span className="figures text-ink">{fmtMoney(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Money received and spent per month, as grouped columns, with a table view. */
export function MoneyChart({ rows }: { rows: MonthRow[] }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Legend />
        <Segmented
          value={view}
          onChange={setView}
          label={t("dashboard.view")}
          items={[
            { value: "chart", label: t("dashboard.chartView") },
            { value: "table", label: t("dashboard.tableView") },
          ]}
        />
      </div>
      {view === "chart" ? (
        <div className="h-64" role="img" aria-label={t("dashboard.incomeAndSpendingByMonth")}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} barGap={2} barCategoryGap="24%" margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="rgb(var(--c-line-soft))" />
              <XAxis dataKey="month" tickFormatter={label} tickLine={false} axisLine={{ stroke: "rgb(var(--c-line))" }} tick={{ fill: "rgb(var(--c-ink-2))", fontSize: 12 }} />
              <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={44} tick={{ fill: "rgb(var(--c-ink-2))", fontSize: 12 }} />
              <Tooltip content={<Tip />} cursor={{ fill: "rgb(var(--c-paper))" }} />
              <Bar dataKey="income" fill={SERIES.income} radius={[4, 4, 0, 0]} maxBarSize={24} />
              <Bar dataKey="expense" fill={SERIES.expense} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="overflow-hidden rounded-panel border border-line">
          <Table phoneHide={[4]} label={t("dashboard.incomeAndSpendingByMonth")}>
            <THead>
              <Th>{t("dashboard.month")}</Th>
              <Th align="right">{t("dashboard.received")}</Th>
              <Th align="right">{t("dashboard.spent")}</Th>
              <Th align="right">{t("dashboard.balance")}</Th>
            </THead>
            <TBody>
              {rows.map((r) => (
                <Tr key={r.month}>
                  <Td>{label(r.month)}</Td>
                  <Td align="right">{fmtMoney(r.income)}</Td>
                  <Td align="right">{fmtMoney(r.expense)}</Td>
                  <Td align="right" className={r.income - r.expense < 0 ? "text-bad" : undefined}>{fmtMoney(r.income - r.expense)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </div>
  );
}
