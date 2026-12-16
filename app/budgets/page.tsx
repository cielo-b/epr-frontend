"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, PiggyBank, Pencil, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, ConfirmDialog, EmptyState, Figures, Input, Modal, Panel, Select, TBody, THead, Table, TableState, Td, Th, Toolbar, Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtMoney, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

type Row = {
  key: string;
  kind: "synod" | "presbytery" | "parish";
  name: string;
  presbytery?: string;
  parishId: string | null;
  presbyteryId: string | null;
  budgetId: string | null;
  status: "draft" | "approved" | null;
  plannedIncome: number;
  actualIncome: number;
  plannedExpense: number;
  actualExpense: number;
};
type Line = { direction: "income" | "expense"; category: string; planned: number; actual: number; note: string | null };
type Detail = {
  year: number;
  budget: { id: string; status: "draft" | "approved"; preparedByName?: string; approvedByName?: string; approvedAt?: string } | null;
  lines: Line[];
  totals: { plannedIncome: number; actualIncome: number; plannedExpense: number; actualExpense: number };
};

const thisYear = new Date().getFullYear();
const YEARS = [thisYear + 1, thisYear, thisYear - 1, thisYear - 2, thisYear - 3];
const unitName = (r: Pick<Row, "kind" | "name">) => (r.kind === "synod" ? t("finance.synodOffice") : r.kind === "presbytery" ? t("finance.presbyteryOffice", { 0: r.name }) : r.name);
const catLabel = (l: Pick<Line, "direction" | "category">) => tEnum(l.direction === "income" ? "contributionType" : "expenseCategory", l.category);

/** Share of the plan reached, as a thin meter with the number beside it. */
function Progress({ planned, actual, spending }: { planned: number; actual: number; spending: boolean }) {
  if (!planned) return <span className="text-ink-3">{actual ? t("budgets.unplanned") : "—"}</span>;
  const pct = Math.round((actual / planned) * 100);
  const over = spending && pct > 100;
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className={over ? "h-full rounded-full bg-bad" : "h-full rounded-full bg-brand"} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className={`w-12 text-right tabular-nums ${over ? "font-medium text-bad" : "text-ink-2"}`}>{pct}%</span>
    </div>
  );
}

export default function BudgetsPage() {
  const user = useCurrentUser();
  const router = useRouter();
  const params = useSearchParams();
  const { addToast } = useToast();
  const year = Number(params.get("year")) || thisYear;
  const unitKey = params.get("unit");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [editing, setEditing] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"approve" | "delete" | null>(null);

  const go = (q: { year?: number; unit?: string | null }) => {
    const p = new URLSearchParams();
    p.set("year", String(q.year ?? year));
    const u = q.unit === undefined ? unitKey : q.unit;
    if (u) p.set("unit", u);
    router.push(`/budgets?${p}`);
  };

  const loadRows = useCallback(() => {
    api.get<Row[]>("/budgets/overview", { params: { year } }).then((r) => setRows(r.data)).catch((err) => addToast(apiError(err), "error"));
  }, [year, addToast]);
  const unit = useMemo(() => rows?.find((r) => r.key === unitKey) ?? null, [rows, unitKey]);
  const loadDetail = useCallback(() => {
    if (!unit) return setDetail(null);
    api
      .get<Detail>("/budgets", { params: { year, parishId: unit.parishId ?? undefined, presbyteryId: unit.parishId ? undefined : unit.presbyteryId ?? undefined } })
      .then((r) => setDetail(r.data))
      .catch((err) => addToast(apiError(err), "error"));
  }, [unit, year, addToast]);

  useEffect(() => {
    if (user) loadRows();
  }, [user, loadRows]);
  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (!user) return null;
  const canEdit = authService.can("CONTRIBUTIONS", "UPDATE");
  const canApprove = authService.can("EXPENSES", "ASSIGN");

  const openEdit = () => {
    const v: Record<string, string> = {};
    detail?.lines.forEach((l) => l.planned && (v[`${l.direction}:${l.category}`] = String(l.planned)));
    setEditing(v);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit || !editing) return;
    setSaving(true);
    try {
      const lines = Object.entries(editing)
        .filter(([, v]) => Number(v) > 0)
        .map(([k, v]) => {
          const [direction, category] = k.split(":");
          return { direction, category, amount: Number(v) };
        });
      await api.put("/budgets", { year, parishId: unit.parishId ?? undefined, presbyteryId: unit.parishId ? undefined : unit.presbyteryId ?? undefined, lines });
      addToast(t("budgets.saved"), "success");
      setEditing(null);
      loadDetail();
      loadRows();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };
  const act = async () => {
    if (!detail?.budget) return;
    try {
      if (confirm === "approve") await api.post(`/budgets/${detail.budget.id}/approve`);
      else await api.delete(`/budgets/${detail.budget.id}`);
      addToast(confirm === "approve" ? t("budgets.approved") : t("budgets.deleted"), "success");
      setConfirm(null);
      loadDetail();
      loadRows();
    } catch (err) {
      addToast(apiError(err), "error");
      setConfirm(null);
    }
  };

  const yearPicker = (
    <Select aria-label={t("budgets.year")} value={year} onChange={(e) => go({ year: Number(e.target.value) })} className="w-28">
      {YEARS.map((y) => (
        <option key={y} value={y}>{y}</option>
      ))}
    </Select>
  );

  // ---- One unit ----
  if (unitKey) {
    const b = detail?.budget;
    const status = b?.status;
    const table = (direction: "income" | "expense") => {
      const lines = (detail?.lines ?? []).filter((l) => l.direction === direction).sort((a, z) => z.planned - a.planned || z.actual - a.actual);
      const planned = lines.reduce((s, l) => s + l.planned, 0);
      const actual = lines.reduce((s, l) => s + l.actual, 0);
      return (
        <Panel flush title={direction === "income" ? t("budgets.income") : t("budgets.spending")}>
          <Table phoneHide={[2, 4]} label={direction === "income" ? t("budgets.income") : t("budgets.spending")}>
            <THead>
              <Th>{t("budgets.kind")}</Th>
              <Th align="right">{t("budgets.planned")}</Th>
              <Th align="right">{direction === "income" ? t("budgets.received") : t("budgets.spent")}</Th>
              <Th align="right">{t("budgets.left")}</Th>
              <Th align="right">{t("budgets.reached")}</Th>
            </THead>
            <TBody>
              {!detail ? (
                <TableState colSpan={5} loading />
              ) : !lines.length ? (
                <TableState colSpan={5} empty={t("budgets.noLines")} />
              ) : (
                <>
                  {lines.map((l) => (
                    <Tr key={l.category}>
                      <Td>{catLabel(l)}</Td>
                      <Td align="right" className="tabular-nums">{l.planned ? fmtMoney(l.planned) : "—"}</Td>
                      <Td align="right" className="tabular-nums">{fmtMoney(l.actual)}</Td>
                      <Td align="right" className="tabular-nums text-ink-2">{l.planned ? fmtMoney(l.planned - l.actual) : "—"}</Td>
                      <Td align="right"><Progress planned={l.planned} actual={l.actual} spending={direction === "expense"} /></Td>
                    </Tr>
                  ))}
                  <Tr>
                    <Td className="font-medium">{t("budgets.total")}</Td>
                    <Td align="right" className="font-medium tabular-nums">{fmtMoney(planned)}</Td>
                    <Td align="right" className="font-medium tabular-nums">{fmtMoney(actual)}</Td>
                    <Td align="right" className="font-medium tabular-nums">{fmtMoney(planned - actual)}</Td>
                    <Td align="right"><Progress planned={planned} actual={actual} spending={direction === "expense"} /></Td>
                  </Tr>
                </>
              )}
            </TBody>
          </Table>
        </Panel>
      );
    };
    return (
      <AppShell
        title={unit ? unitName(unit) : t("budgets.title")}
        subtitle={
          !detail
            ? t("budgets.subtitle")
            : !b
              ? t("budgets.noBudget", { 0: year })
              : status === "approved"
                ? t("budgets.approvedBy", { 0: year, 1: b.approvedByName ?? "" })
                : t("budgets.draftBy", { 0: year, 1: b.preparedByName ?? "" })
        }
        actions={
          <>
            <Button variant="ghost" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => go({ unit: null })}>{t("budgets.allUnits")}</Button>
            {yearPicker}
            {canEdit && detail && <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={openEdit}>{b ? t("budgets.edit") : t("budgets.create")}</Button>}
            {canApprove && status === "draft" && <Button icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => setConfirm("approve")}>{t("budgets.approve")}</Button>}
          </>
        }
      >
        {status && (
          <div className="mb-4 flex items-center gap-3">
            <Badge tone={status === "approved" ? "ok" : "warn"}>{status === "approved" ? t("budgets.stApproved") : t("budgets.stDraft")}</Badge>
            {canEdit && status === "draft" && (
              <Button variant="ghost" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm("delete")}>{t("budgets.deleteDraft")}</Button>
            )}
          </div>
        )}
        {detail && (
          <Figures
            className="mb-6"
            items={[
              { label: t("budgets.plannedIncome"), value: fmtMoney(detail.totals.plannedIncome), note: t("budgets.receivedSoFar", { 0: fmtMoney(detail.totals.actualIncome) }) },
              { label: t("budgets.plannedSpending"), value: fmtMoney(detail.totals.plannedExpense), note: t("budgets.spentSoFar", { 0: fmtMoney(detail.totals.actualExpense) }) },
              { label: t("budgets.plannedBalance"), value: fmtMoney(detail.totals.plannedIncome - detail.totals.plannedExpense), note: t("budgets.actualBalance", { 0: fmtMoney(detail.totals.actualIncome - detail.totals.actualExpense) }) },
            ]}
          />
        )}
        <div className="flex flex-col gap-6">
          {table("income")}
          {table("expense")}
        </div>

        <Modal
          open={!!editing}
          onClose={() => setEditing(null)}
          title={t("budgets.editTitle", { 0: year })}
          description={status === "approved" ? t("budgets.editApprovedHint") : t("budgets.editHint")}
          size="lg"
          onSubmit={save}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>{t("common.discard")}</Button>
              <Button type="submit" loading={saving}>{t("budgets.save")}</Button>
            </>
          }
        >
          {(["income", "expense"] as const).map((dir) => (
            <fieldset key={dir} className="mb-6 last:mb-0">
              <legend className="mb-2 font-medium">{dir === "income" ? t("budgets.income") : t("budgets.spending")}</legend>
              <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {enumOptions(dir === "income" ? "contributionType" : "expenseCategory").map((o) => {
                  const k = `${dir}:${o.value}`;
                  return (
                    <label key={k} className="flex items-center justify-between gap-3">
                      <span className="text-ink-2">{o.label}</span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1000}
                        className="w-40 text-right tabular-nums"
                        value={editing?.[k] ?? ""}
                        placeholder="0"
                        onChange={(e) => setEditing((v) => ({ ...(v ?? {}), [k]: e.target.value }))}
                      />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </Modal>
        <ConfirmDialog
          open={!!confirm}
          tone={confirm === "approve" ? "primary" : "danger"}
          title={confirm === "approve" ? t("budgets.approveTitle") : t("budgets.deleteTitle")}
          message={confirm === "approve" ? t("budgets.approveMessage", { 0: unit ? unitName(unit) : "", 1: year }) : t("budgets.deleteMessage")}
          confirmLabel={confirm === "approve" ? t("budgets.approve") : t("common.delete")}
          onConfirm={act}
          onCancel={() => setConfirm(null)}
        />
      </AppShell>
    );
  }

  // ---- All units ----
  return (
    <AppShell title={t("budgets.title")} subtitle={t("budgets.subtitle")} actions={yearPicker}>
      <Panel flush>
        <Table phoneHide={[2, 3, 5]} label={t("budgets.title")}>
          <THead>
            <Th>{t("budgets.unit")}</Th>
            <Th>{t("budgets.status")}</Th>
            <Th align="right">{t("budgets.plannedIncome")}</Th>
            <Th align="right">{t("budgets.received")}</Th>
            <Th align="right">{t("budgets.plannedSpending")}</Th>
            <Th align="right">{t("budgets.spent")}</Th>
          </THead>
          <TBody>
            {!rows ? (
              <TableState colSpan={6} loading />
            ) : !rows.length ? (
              <TableState colSpan={6} empty={<EmptyState icon={<PiggyBank />} title={t("budgets.nothing")} />} />
            ) : (
              rows.map((r) => (
                <Tr key={r.key} onClick={() => go({ unit: r.key })}>
                  <Td>
                    <div className="font-medium">{unitName(r)}</div>
                    {r.presbytery && <div className="text-sm text-ink-2">{r.presbytery}</div>}
                  </Td>
                  <Td>
                    {r.status ? (
                      <Badge tone={r.status === "approved" ? "ok" : "warn"}>{r.status === "approved" ? t("budgets.stApproved") : t("budgets.stDraft")}</Badge>
                    ) : (
                      <span className="text-ink-3">{t("budgets.stNone")}</span>
                    )}
                  </Td>
                  <Td align="right" className="tabular-nums">{r.plannedIncome ? fmtMoney(r.plannedIncome) : "—"}</Td>
                  <Td align="right" className="tabular-nums text-ink-2">{fmtMoney(r.actualIncome)}</Td>
                  <Td align="right" className="tabular-nums">{r.plannedExpense ? fmtMoney(r.plannedExpense) : "—"}</Td>
                  <Td align="right" className={`tabular-nums ${r.plannedExpense && r.actualExpense > r.plannedExpense ? "font-medium text-bad" : "text-ink-2"}`}>{fmtMoney(r.actualExpense)}</Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
      </Panel>
    </AppShell>
  );
}
