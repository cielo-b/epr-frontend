"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Percent, Send, Trash2, AlertTriangle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, Checkbox, ConfirmDialog, EmptyState, Field, FieldRow, IconButton, Input, Modal, Notice, Panel, Select, TBody, THead, Table, TableState, Td, Textarea, Th, Tr, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtDate, fmtMoney, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

type Owed = { kind: "parish" | "presbytery"; id: string; name: string; presbytery?: string; presbyteryId?: string; income: number; received: number; rate: number; due: number; sent: number; confirmed: number; balance: number; waiting: number; disputed: number };
type Statement = { year: number; month: number | null; rates: Rates; presbyteries: Owed[]; parishes: Owed[] };
type Rates = { parishRate: number; presbyteryRate: number; kinds: string[]; set: boolean };
type Sent = {
  id: string; code: string; parishId: string | null; presbyteryId: string; year: number; month: number; amount: number; method: string; reference?: string | null; sentDate: string; sentById?: string | null; sentByName?: string | null;
  status: "sent" | "confirmed" | "disputed"; confirmedByName?: string | null; note?: string | null; parish?: { name: string } | null; presbytery?: { name: string } | null;
};

const now = new Date();
const YEARS = [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString(document.documentElement.lang || "en", { month: "long" });
const TONE = { sent: "warn", confirmed: "ok", disputed: "bad" } as const;

/** Shares of income sent up: parish → presbytery → Synod. */
export default function RemittancesPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | "">(now.getMonth() + 1);
  const [data, setData] = useState<Statement | null>(null);
  const [history, setHistory] = useState<Sent[] | null>(null);
  const [sending, setSending] = useState<{ owed: Owed; amount: string; method: string; reference: string; sentDate: string; month: number } | null>(null);
  const [rates, setRates] = useState<Rates | null>(null);
  const [disputing, setDisputing] = useState<{ r: Sent; note: string } | null>(null);
  const [removing, setRemoving] = useState<Sent | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const params = { year, month: month || undefined };
    api.get<Statement>("/remittances", { params }).then((r) => setData(r.data)).catch((err) => addToast(apiError(err), "error"));
    api.get<Sent[]>("/remittances/history", { params }).then((r) => setHistory(r.data)).catch(() => setHistory([]));
  }, [year, month, addToast]);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (!user) return null;
  const synod = user.role === "SUPERADMIN" || user.role.startsWith("CHURCH_");
  const presbyteryLevel = user.role.startsWith("PRESBYTERY_");
  const canSend = authService.can("CONTRIBUTIONS", "CREATE");
  const canConfirm = authService.can("CONTRIBUTIONS", "UPDATE");
  const sendsFor = (o: Owed) => canSend && (synod || (o.kind === "presbytery" ? presbyteryLevel : !presbyteryLevel));
  const receives = (r: Sent) => canConfirm && r.sentById !== user.id && (r.parishId ? synod || (presbyteryLevel && user.presbyteryId === r.presbyteryId) : synod);

  const openSend = (o: Owed) =>
    setSending({ owed: o, amount: o.balance ? String(o.balance) : "", method: "mobile_money", reference: "", sentDate: new Date().toISOString().slice(0, 10), month: month || now.getMonth() + 1 });

  const run = async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      addToast(ok, "success");
      after?.();
      load();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const owedTable = (rows: Owed[], kind: "parish" | "presbytery") => (
    <Panel
      flush
      title={kind === "parish" ? t("remit.parishes") : t("remit.presbyteries")}
      description={kind === "parish" ? t("remit.parishesHint", { 0: data?.rates.parishRate ?? 0 }) : t("remit.presbyteriesHint", { 0: data?.rates.presbyteryRate ?? 0 })}
    >
      <Table phoneHide={kind === "presbytery" ? [2, 3, 4, 5, 6] : [2, 3, 4, 5]} label={kind === "parish" ? t("remit.parishes") : t("remit.presbyteries")}>
        <THead>
          <Th>{kind === "parish" ? t("common.parish") : t("common.presbytery")}</Th>
          <Th align="right">{t("remit.income")}</Th>
          {kind === "presbytery" && <Th align="right">{t("remit.fromParishes")}</Th>}
          <Th align="right">{t("remit.due")}</Th>
          <Th align="right">{t("remit.sent")}</Th>
          <Th align="right">{t("remit.balance")}</Th>
          <Th>{t("remit.state")}</Th>
          <Th><span className="sr-only">{t("common.actions")}</span></Th>
        </THead>
        <TBody>
          {!data ? (
            <TableState colSpan={8} loading />
          ) : (
            rows.map((o) => (
              <Tr key={o.id}>
                <Td>
                  <div className="font-medium">{kind === "presbytery" ? t("finance.presbyteryOffice", { 0: o.name }) : o.name}</div>
                  {o.presbytery && <div className="text-sm text-ink-2">{o.presbytery}</div>}
                  <PhoneOnly>{t("remit.balance")}: <span className="tabular-nums text-ink">{fmtMoney(o.balance)}</span></PhoneOnly>
                </Td>
                <Td align="right" className="tabular-nums text-ink-2">{fmtMoney(o.income)}</Td>
                {kind === "presbytery" && <Td align="right" className="tabular-nums text-ink-2">{fmtMoney(o.received)}</Td>}
                <Td align="right" className="tabular-nums">{fmtMoney(o.due)}</Td>
                <Td align="right" className="tabular-nums">{fmtMoney(o.sent)}</Td>
                <Td align="right" className={`tabular-nums ${o.balance ? "font-medium" : "text-ink-3"}`}>{fmtMoney(o.balance)}</Td>
                <Td>
                  {o.disputed ? (
                    <Badge tone="bad">{t("remit.stQuestioned")}</Badge>
                  ) : o.waiting ? (
                    <Badge tone="warn">{t("remit.stToConfirm")}</Badge>
                  ) : !o.due ? (
                    <span className="text-ink-3">{t("remit.stNothingDue")}</span>
                  ) : o.balance ? (
                    <Badge tone="neutral">{t("remit.stOwing")}</Badge>
                  ) : (
                    <Badge tone="ok">{t("remit.stPaid")}</Badge>
                  )}
                </Td>
                <Td align="right">
                  {sendsFor(o) && (
                    <Button variant="ghost" size="sm" icon={<Send className="h-4 w-4" />} onClick={() => openSend(o)}>{t("remit.record")}</Button>
                  )}
                </Td>
              </Tr>
            ))
          )}
        </TBody>
      </Table>
    </Panel>
  );

  return (
    <AppShell
      title={t("remit.title")}
      subtitle={t("remit.subtitle")}
      actions={
        <>
          <Select aria-label={t("remit.month")} value={month} onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : "")} className="w-40">
            <option value="">{t("remit.wholeYear")}</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>{monthName(i + 1)}</option>
            ))}
          </Select>
          <Select aria-label={t("remit.year")} value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28">
            {YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </Select>
          <Button variant="secondary" icon={<Percent className="h-4 w-4" />} onClick={() => data && setRates({ ...data.rates })}>{t("remit.shares")}</Button>
        </>
      }
    >
      {data && !data.rates.set && <Notice tone="warn" className="mb-4">{synod ? t("remit.defaultRatesSynod") : t("remit.defaultRates")}</Notice>}
      <div className="flex flex-col gap-6">
        {!!data?.presbyteries.length && owedTable(data.presbyteries, "presbytery")}
        {(!data || data.parishes.length > 0) && owedTable(data?.parishes ?? [], "parish")}

        <Panel flush title={t("remit.history")}>
          <Table phoneHide={[2, 3, 5, 6]} label={t("remit.history")}>
            <THead>
              <Th>{t("remit.reference")}</Th>
              <Th>{t("remit.from")}</Th>
              <Th>{t("remit.period")}</Th>
              <Th align="right">{t("remit.amount")}</Th>
              <Th>{t("remit.how")}</Th>
              <Th>{t("remit.state")}</Th>
              <Th><span className="sr-only">{t("common.actions")}</span></Th>
            </THead>
            <TBody>
              {!history ? (
                <TableState colSpan={7} loading />
              ) : !history.length ? (
                <TableState colSpan={7} empty={<EmptyState icon={<Send />} title={t("remit.noneSent")} />} />
              ) : (
                history.map((r) => (
                  <Tr key={r.id}>
                    <Td className="font-medium tabular-nums">
                      {r.code}
                      <PhoneOnly className="font-normal">{r.parish?.name ?? t("finance.presbyteryOffice", { 0: r.presbytery?.name ?? "" })}, {monthName(r.month)} {r.year}</PhoneOnly>
                      <PhoneOnly className="font-normal"><Badge tone={TONE[r.status]}>{t(`remit.st${r.status[0].toUpperCase()}${r.status.slice(1)}`)}</Badge></PhoneOnly>
                    </Td>
                    <Td>
                      <div>{r.parish?.name ?? t("finance.presbyteryOffice", { 0: r.presbytery?.name ?? "" })}</div>
                      <div className="text-sm text-ink-2">{r.parishId ? t("remit.toPresbytery", { 0: r.presbytery?.name ?? "" }) : t("remit.toSynod")}</div>
                    </Td>
                    <Td className="text-ink-2">{monthName(r.month)} {r.year}</Td>
                    <Td align="right" className="tabular-nums">{fmtMoney(r.amount)}</Td>
                    <Td>
                      <div>{tEnum("paymentMethod", r.method)}</div>
                      <div className="text-sm text-ink-2">{[fmtDate(r.sentDate), r.reference].filter(Boolean).join(" · ")}</div>
                    </Td>
                    <Td>
                      <Badge tone={TONE[r.status]}>{t(`remit.st${r.status[0].toUpperCase()}${r.status.slice(1)}`)}</Badge>
                      {r.status !== "sent" && r.confirmedByName && <div className="mt-1 text-sm text-ink-2">{r.confirmedByName}</div>}
                      {r.status === "disputed" && r.note && <div className="mt-1 max-w-[16rem] text-sm text-ink-2">{r.note}</div>}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-0.5">
                        {r.status !== "confirmed" && receives(r) && (
                          <>
                            <IconButton label={t("remit.confirm")} size="sm" onClick={() => run(() => api.post(`/remittances/${r.id}/confirm`), t("remit.confirmed"))}>
                              <Check className="h-4 w-4" />
                            </IconButton>
                            {r.status === "sent" && (
                              <IconButton label={t("remit.question")} size="sm" onClick={() => setDisputing({ r, note: "" })}>
                                <AlertTriangle className="h-4 w-4" />
                              </IconButton>
                            )}
                          </>
                        )}
                        {r.status !== "confirmed" && canSend && r.sentById === user.id && (
                          <IconButton label={t("remit.withdraw")} size="sm" tone="danger" onClick={() => setRemoving(r)}>
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        )}
                      </div>
                    </Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
        </Panel>
      </div>

      <Modal
        open={!!sending}
        onClose={() => setSending(null)}
        title={t("remit.recordTitle")}
        description={sending ? t(sending.owed.kind === "parish" ? "remit.recordHintParish" : "remit.recordHintPresbytery", { 0: sending.owed.name }) : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          if (!sending) return;
          const s = sending;
          run(
            () =>
              api.post("/remittances", {
                [s.owed.kind === "parish" ? "parishId" : "presbyteryId"]: s.owed.id,
                year,
                month: s.month,
                amount: Number(s.amount),
                method: s.method,
                reference: s.reference || undefined,
                sentDate: s.sentDate,
              }),
            t("remit.recorded"),
            () => setSending(null),
          );
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSending(null)}>{t("common.discard")}</Button>
            <Button type="submit" loading={busy}>{t("remit.record")}</Button>
          </>
        }
      >
        {sending && (
          <div className="flex flex-col gap-4">
            <FieldRow>
              <Field label={t("remit.forMonth")} required>
                <Select value={sending.month} onChange={(e) => setSending({ ...sending, month: Number(e.target.value) })}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>{monthName(i + 1)} {year}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("remit.amount")} required hint={sending.owed.balance ? t("remit.balanceHint", { 0: fmtMoney(sending.owed.balance) }) : undefined}>
                <Input type="number" inputMode="numeric" min={1} value={sending.amount} onChange={(e) => setSending({ ...sending, amount: e.target.value })} required />
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("remit.how")} required>
                <Select value={sending.method} onChange={(e) => setSending({ ...sending, method: e.target.value })}>
                  {enumOptions("paymentMethod").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("remit.sentOn")} required>
                <Input type="date" value={sending.sentDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setSending({ ...sending, sentDate: e.target.value })} required />
              </Field>
            </FieldRow>
            <Field label={t("remit.reference")} hint={t("remit.referenceHint")}>
              <Input value={sending.reference} onChange={(e) => setSending({ ...sending, reference: e.target.value })} maxLength={100} />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={!!rates}
        onClose={() => setRates(null)}
        title={t("remit.sharesTitle")}
        description={t("remit.sharesHint")}
        onSubmit={
          synod && canConfirm
            ? (e) => {
                e.preventDefault();
                if (!rates) return;
                run(() => api.put("/remittances/rates", { parishRate: Number(rates.parishRate), presbyteryRate: Number(rates.presbyteryRate), kinds: rates.kinds }), t("remit.sharesSaved"), () => setRates(null));
              }
            : undefined
        }
        footer={
          synod && canConfirm ? (
            <>
              <Button variant="secondary" onClick={() => setRates(null)}>{t("common.discard")}</Button>
              <Button type="submit" loading={busy}>{t("remit.saveShares")}</Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setRates(null)}>{t("common.close")}</Button>
          )
        }
      >
        {rates && (
          <fieldset disabled={!(synod && canConfirm)} className="flex flex-col gap-4">
            <FieldRow>
              <Field label={t("remit.parishShare")} required>
                <Input type="number" min={0} max={100} step={0.5} value={rates.parishRate} onChange={(e) => setRates({ ...rates, parishRate: e.target.value as unknown as number })} required />
              </Field>
              <Field label={t("remit.presbyteryShare")} required>
                <Input type="number" min={0} max={100} step={0.5} value={rates.presbyteryRate} onChange={(e) => setRates({ ...rates, presbyteryRate: e.target.value as unknown as number })} required />
              </Field>
            </FieldRow>
            <div>
              <p className="mb-2 font-medium">{t("remit.countedOn")}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {enumOptions("contributionType").map((o) => (
                  <Checkbox
                    key={o.value}
                    label={o.label}
                    checked={rates.kinds.includes(o.value)}
                    onChange={(e) => setRates({ ...rates, kinds: e.target.checked ? [...rates.kinds, o.value] : rates.kinds.filter((k) => k !== o.value) })}
                  />
                ))}
              </div>
            </div>
          </fieldset>
        )}
      </Modal>

      <Modal
        open={!!disputing}
        onClose={() => setDisputing(null)}
        title={t("remit.questionTitle")}
        description={t("remit.questionHint")}
        onSubmit={(e) => {
          e.preventDefault();
          if (!disputing) return;
          run(() => api.post(`/remittances/${disputing.r.id}/dispute`, { note: disputing.note }), t("remit.questioned"), () => setDisputing(null));
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDisputing(null)}>{t("common.discard")}</Button>
            <Button type="submit" loading={busy}>{t("remit.question")}</Button>
          </>
        }
      >
        <Field label={t("remit.whatIsWrong")} required>
          <Textarea value={disputing?.note ?? ""} onChange={(e) => setDisputing((d) => (d ? { ...d, note: e.target.value } : d))} required maxLength={500} rows={3} />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!removing}
        title={t("remit.withdrawTitle")}
        message={t("remit.withdrawMessage", { 0: removing?.code ?? "" })}
        confirmLabel={t("remit.withdraw")}
        onConfirm={() => removing && run(() => api.delete(`/remittances/${removing.id}`), t("remit.withdrawn"), () => setRemoving(null))}
        onCancel={() => setRemoving(null)}
      />
    </AppShell>
  );
}
