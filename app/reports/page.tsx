"use client";

import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PlaceFilters } from "@/components/PlaceFields";
import { RegistersPanel } from "@/components/RegistersPanel";
import { useToast } from "@/components/ToastProvider";
import { Button, Field, Input, Loading, Panel, Segmented, Select, TBody, THead, Table, TableState, Td, Th, Toolbar } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { fmtMoney, fmtNum, t } from "@/lib/i18n";
import { endTask, startTask } from "@/lib/usage";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePlaces } from "@/lib/usePlaces";

type Kind = "finance" | "membership" | "sacraments" | "annual";
type Report = { title: string; subtitle: string; tables: { title: string; columns: { label: string; numeric?: boolean; money?: boolean }[]; rows: (string | number)[][]; total?: (string | number)[] }[] };

const KINDS: { value: Kind; perm: string }[] = [
  { value: "finance", perm: "CONTRIBUTIONS" },
  { value: "membership", perm: "MEMBERS" },
  { value: "sacraments", perm: "SACRAMENTS" },
  { value: "annual", perm: "CONTRIBUTIONS" },
];

const iso = (d: Date) => d.toISOString().slice(0, 10);
function preset(name: string): [string, string] {
  const now = new Date();
  const y = now.getFullYear();
  if (name === "lastYear") return [`${y - 1}-01-01`, `${y - 1}-12-31`];
  if (name === "thisMonth") return [iso(new Date(Date.UTC(y, now.getMonth(), 1))), iso(new Date(Date.UTC(y, now.getMonth() + 1, 0)))];
  if (name === "lastMonth") return [iso(new Date(Date.UTC(y, now.getMonth() - 1, 1))), iso(new Date(Date.UTC(y, now.getMonth(), 0)))];
  return [`${y}-01-01`, `${y}-12-31`];
}

/** Every report on one page: choose the report, period and part of the church; read it, or download it. */
export default function ReportsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const places = usePlaces(!!user);
  const allowed = useMemo(
    () => (user ? KINDS.filter((k) => authService.can(k.perm, "VIEW") && (k.value !== "annual" || authService.can("MEMBERS", "VIEW"))) : []),
    [user],
  );
  const [kind, setKind] = useState<Kind>("finance");
  const [[from, to], setPeriod] = useState<[string, string]>(() => preset("thisYear"));
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const [year, setYear] = useState(() => new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0));
  const annual = kind === "annual";
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<"" | "pdf" | "xlsx">("");

  // Time from opening the page to downloading the report, for the pilot figures.
  useEffect(() => startTask("monthly_report"), []);

  useEffect(() => {
    if (allowed.length && !allowed.some((k) => k.value === kind)) setKind(allowed[0].value);
  }, [allowed, kind]);

  const params = useMemo(() => {
    const p = annual ? new URLSearchParams({ year: String(year) }) : new URLSearchParams({ from, to });
    if (place.presbyteryId) p.set("presbyteryId", place.presbyteryId);
    if (place.parishId) p.set("parishId", place.parishId);
    return p;
  }, [from, to, place, annual, year]);

  useEffect(() => {
    if (!user || !allowed.some((k) => k.value === kind) || (!annual && (!from || !to || from > to))) return;
    let live = true;
    setLoading(true);
    api
      .get<Report>(`/reports/${kind}?${params}`)
      .then((r) => live && setReport(r.data))
      .catch((err) => live && (setReport(null), addToast(apiError(err), "error")))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [user, kind, params, allowed, from, to, annual, addToast]);

  const download = async (format: "pdf" | "xlsx") => {
    setBusy(format);
    try {
      await downloadFile(`/reports/${kind}?${params}&format=${format}`, annual ? `annual-report-${year}.${format}` : `${kind}-${from}-${to}.${format}`);
      endTask("monthly_report");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy("");
    }
  };

  if (!user) return null;
  const cell = (v: string | number, money?: boolean) => (typeof v === "number" ? (money ? fmtMoney(v) : fmtNum(v)) : v);

  return (
    <AppShell
      title={t("reports.title")}
      subtitle={t("reports.subtitle")}
      actions={
        <>
          <Button variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />} loading={busy === "xlsx"} onClick={() => download("xlsx")}>
            {t("reports.excel")}
          </Button>
          <Button icon={<FileText className="h-4 w-4" />} loading={busy === "pdf"} onClick={() => download("pdf")}>
            {t("reports.pdf")}
          </Button>
        </>
      }
    >
      <Panel flush>
        <Toolbar>
          <Segmented label={t("reports.which")} value={kind} onChange={setKind} items={allowed.map((k) => ({ value: k.value, label: t(`reports.${k.value}`) }))} />
          <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
        </Toolbar>
        {annual ? (
          <div className="flex flex-wrap items-end gap-4 border-t border-line px-5 py-4">
            <Field label={t("reports.year")}>
              <Select value={String(year)} onChange={(e) => setYear(Number(e.target.value))}>
                {Array.from({ length: 8 }, (_, i) => new Date().getFullYear() - i).map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </Select>
            </Field>
            <p className="max-w-prose pb-2 text-sm text-ink-2">{t("reports.annualHint")}</p>
          </div>
        ) : (
        <div className="flex flex-wrap items-end gap-4 border-t border-line px-5 py-4">
          <Field label={t("reports.from")}>
            <Input type="date" value={from} max={to} onChange={(e) => setPeriod([e.target.value, to])} />
          </Field>
          <Field label={t("reports.to")}>
            <Input type="date" value={to} min={from} onChange={(e) => setPeriod([from, e.target.value])} />
          </Field>
          <div className="flex flex-wrap gap-2 pb-0.5">
            {["thisMonth", "lastMonth", "thisYear", "lastYear"].map((p) => (
              <Button key={p} variant="ghost" size="sm" onClick={() => setPeriod(preset(p))}>
                {t(`reports.${p}`)}
              </Button>
            ))}
          </div>
        </div>
        )}
      </Panel>

      {loading && !report ? (
        <Loading />
      ) : (
        report && (
          <div className="mt-6 flex flex-col gap-6">
            <p className="text-ink-2">{report.subtitle}</p>
            {report.tables.map((tb) => (
              <Panel key={tb.title} flush title={tb.title}>
                <Table label={tb.title}>
                  <THead>
                    {tb.columns.map((c) => (
                      <Th key={c.label} align={c.numeric ? "right" : undefined}>{c.label}</Th>
                    ))}
                  </THead>
                  <TBody>
                    {!tb.rows.length ? (
                      <TableState colSpan={tb.columns.length} empty={t("reports.nothing")} />
                    ) : (
                      tb.rows.map((r, i) => (
                        <tr key={i} className="border-t border-line">
                          {r.map((v, j) => (
                            <Td key={j} align={tb.columns[j]?.numeric ? "right" : undefined} className={j === 0 ? "font-medium" : "tabular-nums"}>
                              {cell(v, tb.columns[j]?.money)}
                            </Td>
                          ))}
                        </tr>
                      ))
                    )}
                    {tb.total && tb.rows.length > 0 && (
                      <tr className="border-t-2 border-ink font-medium">
                        {tb.total.map((v, j) => (
                          <Td key={j} align={tb.columns[j]?.numeric ? "right" : undefined} className="tabular-nums">
                            {cell(v, tb.columns[j]?.money)}
                          </Td>
                        ))}
                      </tr>
                    )}
                  </TBody>
                </Table>
              </Panel>
            ))}
          </div>
        )
      )}

      <div className="mt-6">
        <RegistersPanel />
      </div>
    </AppShell>
  );
}
