"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FileDown, Paperclip, Plus, Receipt, Wallet, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DataTransfer, RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  Figures,
  IconButton,
  Input,
  Modal,
  Pagination,
  Panel,
  SearchInput,
  Select,
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Textarea,
  Th,
  Toolbar,
  Tr,
  statusTone, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { downloadFile } from "@/lib/files";
import { apiError, clean } from "@/lib/forms";
import { enumOptions, fmtDate, fmtMoney, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface Expense {
  id: string;
  voucherNumber: string;
  category: string;
  description: string;
  amount: number | string;
  currency?: string;
  date: string;
  status: string;
  payeeName?: string;
  payeePhone?: string;
  notes?: string;
  parishId?: string;
  presbyteryId?: string;
  parish?: { name: string };
  requestedBy?: string;
  requestedByName?: string;
  approvedByName?: string;
  paidByName?: string;
  rejectionReason?: string;
  receiptUrl?: string;
}

interface Stats {
  totalAmount: number;
  byStatus: { status: string; count: number; total: number }[];
}

const PAY_METHODS = ["mobile_money", "bank_transfer", "cheque", "cash"];
const today = () => new Date().toISOString().slice(0, 10);
const editable = (e: Expense) => e.status === "pending" || e.status === "rejected";

const EMPTY = {
  category: "supplies",
  description: "",
  amount: "",
  date: today(),
  payeeName: "",
  payeePhone: "",
  presbyteryId: "",
  parishId: "",
  notes: "",
};

export default function ExpensesPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const places = usePlaces(!!user);
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [range, setRange] = useState({ startDate: "", endDate: "" });
  const filters = { ...place, category, status, ...range };
  const list = usePagedList<Expense>("/expenses", { enabled: !!user, filters });
  const [stats, setStats] = useState<Stats | null>(null);

  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingVoucher, setEditingVoucher] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [approving, setApproving] = useState<Expense | null>(null);
  const [rejecting, setRejecting] = useState<Expense | null>(null);
  const [reason, setReason] = useState("");
  const [paying, setPaying] = useState<Expense | null>(null);
  const [payment, setPayment] = useState({ method: "mobile_money", reference: "" });
  const [toDelete, setToDelete] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [receiptFor, setReceiptFor] = useState<Expense | null>(null);

  const placeKey = JSON.stringify({ ...place, ...range });
  const loadStats = () => {
    const params = Object.fromEntries(Object.entries({ ...place, ...range }).filter(([, v]) => v));
    api.get("/expenses/statistics", { params }).then((r) => setStats(r.data)).catch(() => setStats(null));
  };
  useEffect(() => {
    if (user) loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, placeKey]);

  const reload = () => {
    list.reload();
    loadStats();
  };

  const can = (action: string) => authService.can("EXPENSES", action);
  const canApprove = can("ASSIGN");
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditingId(null);
    const only = places.parishes.length === 1 ? places.parishes[0].id : "";
    setForm({ ...EMPTY, date: today(), presbyteryId: place.presbyteryId || places.presbyteryOf(only), parishId: place.parishId || only });
    setFormOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditingId(e.id);
    setEditingVoucher(e.voucherNumber);
    setForm({
      category: e.category,
      description: e.description,
      amount: String(Number(e.amount)),
      date: e.date.slice(0, 10),
      payeeName: e.payeeName ?? "",
      payeePhone: e.payeePhone ?? "",
      presbyteryId: e.presbyteryId ?? places.presbyteryOf(e.parishId),
      parishId: e.parishId ?? "",
      notes: e.notes ?? "",
    });
    setFormOpen(true);
  };

  /** Runs an action, shows its result and reloads the list. */
  const act = async (fn: () => Promise<unknown>, done: string, close: () => void) => {
    setBusy(true);
    try {
      await fn();
      addToast(done, "success");
      close();
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // The voucher number and the requester are set by the server.
      const payload = clean({ ...form, amount: Number(form.amount) });
      if (editingId) await api.patch(`/expenses/${editingId}`, payload);
      else await api.post("/expenses", payload);
      addToast(t("expenses.expenseRequestSentForApproval"), "success");
      setFormOpen(false);
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const attach = (file: File) => {
    if (!receiptFor) return;
    const body = new FormData();
    body.append("file", file);
    act(
      () => api.post(`/expenses/${receiptFor.id}/receipt`, body, { headers: { "Content-Type": "multipart/form-data" } }),
      t("expenses.receiptAttached"),
      () => setReceiptFor(null),
    );
  };

  const viewReceipt = (e: Expense) =>
    downloadFile(`/expenses/${e.id}/receipt`, `${e.voucherNumber}-receipt`, true).catch((err) => addToast(apiError(err), "error"));

  if (!user) return null;

  const filtered = !!(list.query || category || status || place.presbyteryId || place.parishId || range.startDate || range.endDate);
  const byStatus = (s: string) => stats?.byStatus.find((r) => r.status === s) ?? { count: 0, total: 0 };

  return (
    <AppShell
      title={t("expenses.expenses")}
      subtitle={t("expenses.spendingRequestsApprovalsAndPayments")}
      actions={
        <>
          <DataTransfer module="expenses" onImported={reload} canImport={can("UPLOAD")} canExport={can("DOWNLOAD")} pdf filters={filters} />
          {can("CREATE") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {t("expenses.newExpenseRequest")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {stats && (
          <Figures
            items={[
              { label: t("expenses.waitingForApproval"), value: fmtMoney(byStatus("pending").total), note: t("expenses.requestsCount", { 0: fmtNum(byStatus("pending").count) }), tone: byStatus("pending").count ? "warn" : "default" },
              { label: t("expenses.toPay"), value: fmtMoney(byStatus("approved").total), note: t("expenses.requestsCount", { 0: fmtNum(byStatus("approved").count) }) },
              { label: t("expenses.paidOut"), value: fmtMoney(byStatus("paid").total), note: t("expenses.requestsCount", { 0: fmtNum(byStatus("paid").count) }) },
            ]}
          />
        )}

        <Panel flush>
          <Toolbar>
            <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchExpenses")} className="md:w-72" />
            <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
            <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("expenses.category")} className="md:w-44">
              <option value="">{t("expenses.allCategories")}</option>
              {enumOptions("expenseCategory").map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("common.status")} className="md:w-40">
              <option value="">{t("list.allStatuses")}</option>
              {enumOptions("expenseStatus").map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
            <Input
              type="date"
              aria-label={t("field.fromDate")}
              value={range.startDate}
              max={range.endDate || undefined}
              onChange={(e) => setRange((r) => ({ ...r, startDate: e.target.value }))}
              className="md:w-40"
            />
            <Input
              type="date"
              aria-label={t("field.toDate")}
              value={range.endDate}
              min={range.startDate || undefined}
              onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))}
              className="md:w-40"
            />
          </Toolbar>
          <Table phoneHide={[2, 3, 4, 5, 7]} label={t("expenses.expenses")}>
            <THead>
              <Th>{t("expenses.voucherCol")}</Th>
              <Th>{t("field.date")}</Th>
              <Th>{t("expenses.purpose")}</Th>
              <Th>{t("expenses.payee")}</Th>
              <Th>{t("common.parish")}</Th>
              <Th align="right">{t("expenses.amount")}</Th>
              <Th>{t("common.status")}</Th>
              <Th><span className="sr-only">{t("common.actions")}</span></Th>
            </THead>
            <TBody>
              {list.loading && !list.items.length ? (
                <TableState colSpan={8} loading />
              ) : !list.items.length ? (
                <TableState
                  colSpan={8}
                  empty={
                    filtered ? (
                      t("common.noResults")
                    ) : (
                      <EmptyState
                        icon={<Receipt />}
                        title={t("list.noExpenses")}
                        action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("expenses.newExpenseRequest")}</Button>}
                      />
                    )
                  }
                />
              ) : (
                list.items.map((e) => {
                  const own = e.requestedBy === user.id;
                  return (
                    <Tr key={e.id}>
                      <Td className="figures text-ink-2">
                        {e.voucherNumber}
                        <PhoneOnly className="font-sans text-ink">{e.description}</PhoneOnly>
                        <PhoneOnly className="font-sans"><span>{fmtDate(e.date)}</span><Badge tone={statusTone(e.status)}>{tEnum("expenseStatus", e.status)}</Badge></PhoneOnly>
                      </Td>
                      <Td>{fmtDate(e.date)}</Td>
                      <Td>
                        <div>{e.description}</div>
                        <div className="text-sm text-ink-2">
                          {tEnum("expenseCategory", e.category)}
                          {e.requestedByName && `, ${t("expenses.requestedBy", { 0: e.requestedByName })}`}
                        </div>
                        {e.status === "rejected" && e.rejectionReason && (
                          <div className="text-sm text-bad">{t("expenses.rejectedBecause", { 0: e.rejectionReason })}</div>
                        )}
                      </Td>
                      <Td>{e.payeeName || <span className="text-ink-3">—</span>}</Td>
                      <Td className="text-ink-2">{e.parish?.name ?? t("expenses.headOffice")}</Td>
                      <Td align="right" className="font-medium">{fmtMoney(e.amount, e.currency)}</Td>
                      <Td>
                        <Badge tone={statusTone(e.status)}>{tEnum("expenseStatus", e.status)}</Badge>
                      </Td>
                      <Td>
                        <RowActions
                          onEdit={can("UPDATE") && editable(e) ? () => openEdit(e) : undefined}
                          onDelete={can("DELETE") && editable(e) ? () => setToDelete(e) : undefined}
                        >
                          {canApprove && e.status === "pending" && !own && (
                            <>
                              <IconButton label={t("expenses.approve")} size="sm" onClick={() => setApproving(e)}>
                                <Check className="h-4 w-4" />
                              </IconButton>
                              <IconButton
                                label={t("common.reject")}
                                size="sm"
                                tone="danger"
                                onClick={() => {
                                  setRejecting(e);
                                  setReason("");
                                }}
                              >
                                <X className="h-4 w-4" />
                              </IconButton>
                            </>
                          )}
                          {can("UPDATE") && e.status === "approved" && (
                            <IconButton
                              label={t("expenses.recordPayment")}
                              size="sm"
                              onClick={() => {
                                setPaying(e);
                                setPayment({ method: "mobile_money", reference: "" });
                              }}
                            >
                              <Wallet className="h-4 w-4" />
                            </IconButton>
                          )}
                          <IconButton
                            label={t("downloads.voucher")}
                            size="sm"
                            onClick={() => downloadFile(`/expenses/${e.id}/voucher.pdf`, `voucher-${e.voucherNumber}.pdf`).catch((err) => addToast(apiError(err), "error"))}
                          >
                            <FileDown className="h-4 w-4" />
                          </IconButton>
                          {e.receiptUrl ? (
                            <IconButton label={t("expenses.viewReceipt")} size="sm" onClick={() => viewReceipt(e)}>
                              <Receipt className="h-4 w-4" />
                            </IconButton>
                          ) : (
                            can("UPDATE") && (
                              <IconButton
                                label={t("expenses.attachReceipt")}
                                size="sm"
                                onClick={() => {
                                  setReceiptFor(e);
                                  fileInput.current?.click();
                                }}
                              >
                                <Paperclip className="h-4 w-4" />
                              </IconButton>
                            )
                          )}
                        </RowActions>
                      </Td>
                    </Tr>
                  );
                })
              )}
            </TBody>
          </Table>
          <Pagination {...list.pager} />
        </Panel>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="hidden"
        aria-label={t("expenses.attachReceiptPdfJpegOrPng")}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) attach(f);
        }}
      />

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? t("expenses.editRequest") : t("expenses.newExpenseRequest")}
        description={editingId ? editingVoucher : t("expenses.voucherAuto")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("expenses.sendForApproval")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("expenses.expenseRequest")}>
            <Field label={t("expenses.whatIsTheMoneyFor")} required>
              <Input value={form.description} onChange={set("description")} placeholder={t("expenses.eGRepairOfTheChurch")} required />
            </Field>
            <FieldRow cols={3}>
              <Field label={t("expenses.category")} required>
                <Select value={form.category} onChange={set("category")}>
                  {enumOptions("expenseCategory").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("expenses.amountRwf")} required>
                <Input type="number" min={1} step="any" inputMode="decimal" value={form.amount} onChange={set("amount")} required className="figures" />
              </Field>
              <Field label={t("expenses.date")} required>
                <Input type="date" value={form.date} onChange={set("date")} required />
              </Field>
            </FieldRow>
          </FieldGroup>

          <FieldGroup title={t("expenses.whoPays")}>
            <PlaceFields
              places={places}
              presbyteryId={form.presbyteryId}
              parishId={form.parishId}
              parishRequired={false}
              parishLabel={t("expenses.parishOptional")}
              parishEmpty={t("expenses.headOfficeGeneralSynod")}
              onChange={(v) => setForm((f) => ({ ...f, presbyteryId: v.presbyteryId, parishId: v.parishId }))}
            />
          </FieldGroup>

          <FieldGroup title={t("expenses.whoWillReceiveTheMoney")}>
            <FieldRow>
              <Field label={t("expenses.payee")}>
                <Input value={form.payeeName} onChange={set("payeeName")} />
              </Field>
              <Field label={t("expenses.payeePhone")}>
                <Input type="tel" value={form.payeePhone} onChange={set("payeePhone")} placeholder="+250 7…" />
              </Field>
            </FieldRow>
            <Field label={t("field.notes")}>
              <Textarea value={form.notes} onChange={set("notes")} />
            </Field>
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!approving}
        title={t("expenses.approveExpense")}
        message={t("expenses.approveThisExpenseOnceApprovedThe")}
        confirmLabel={t("expenses.approve")}
        tone="primary"
        loading={busy}
        onConfirm={() => approving && act(() => api.patch(`/expenses/${approving.id}/approve`), t("expenses.expenseApprovedItCanNowBe"), () => setApproving(null))}
        onCancel={() => setApproving(null)}
      />

      <Modal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title={t("expenses.rejectExpenseRequest")}
        description={rejecting ? `${rejecting.voucherNumber}, ${fmtMoney(rejecting.amount)}` : undefined}
        size="sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (rejecting) act(() => api.patch(`/expenses/${rejecting.id}/reject`, { reason }), t("expenses.expenseRequestRejectedTheRequesterCan"), () => setRejecting(null));
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejecting(null)}>{t("expenses.notNow")}</Button>
            <Button type="submit" variant="danger" loading={busy}>{t("common.reject")}</Button>
          </>
        }
      >
        <Field label={t("expenses.reasonTheRequesterWillSeeIt")} required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus />
        </Field>
      </Modal>

      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title={t("expenses.recordPayment")}
        description={paying ? `${paying.voucherNumber}, ${t("expenses.amountToPay")}: ${fmtMoney(paying.amount)}` : undefined}
        size="sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (paying) act(() => api.patch(`/expenses/${paying.id}/pay`, clean(payment)), t("expenses.paymentRecorded"), () => setPaying(null));
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPaying(null)}>{t("common.discard")}</Button>
            <Button type="submit" loading={busy}>{t("expenses.confirmPayment")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label={t("field.method")} required>
            <Select value={payment.method} onChange={(e) => setPayment((p) => ({ ...p, method: e.target.value }))}>
              {PAY_METHODS.map((m) => (
                <option key={m} value={m}>{tEnum("paymentMethod", m)}</option>
              ))}
            </Select>
          </Field>
          {payment.method !== "cash" && (
            <Field label={t("expenses.paymentReference")} hint={t("expenses.mobileMoneyBankOrChequeReference")}>
              <Input value={payment.reference} onChange={(e) => setPayment((p) => ({ ...p, reference: e.target.value }))} />
            </Field>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("expenses.deleteRequest")}
        message={t("expenses.deleteRequestMessage")}
        confirmLabel={t("common.delete")}
        loading={busy}
        onConfirm={() => toDelete && act(() => api.delete(`/expenses/${toDelete.id}`), t("expenses.requestDeleted"), () => setToDelete(null))}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
