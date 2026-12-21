"use client";

import { useEffect, useState } from "react";
import { Coins, FileDown, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DataTransfer, RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { useToast } from "@/components/ToastProvider";
import {
  Button,
  ConfirmDialog,
  IconButton,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  Figures,
  Input,
  Modal,
  Pagination,
  Panel,
  RecordPicker,
  SearchInput,
  Segmented,
  Select,
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Textarea,
  Th,
  Toolbar,
  Tr, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { downloadFile } from "@/lib/files";
import { enumOptions, fmtDate, fmtMoney, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface Contribution {
  id: string;
  amount: number | string;
  currency?: string;
  type: string;
  date: string;
  memberId?: string;
  contributorName?: string;
  isAnonymous?: boolean;
  parishId: string;
  purpose?: string;
  notes?: string;
  paymentMethod: string;
  transactionReference?: string;
  receiptNumber: string;
  member?: { firstName: string; lastName: string };
  parish?: { name: string };
}

interface Summary {
  totalAmount: number;
  totalCount: number;
  byType: Record<string, { count: number; amount: number }>;
}

type MemberRow = { id: string; firstName: string; lastName: string; membershipNumber: string; parishId: string; parish?: { name: string } };
type Giver = "member" | "other" | "anonymous";

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  amount: "",
  type: "offering",
  date: today(),
  memberId: "",
  contributorName: "",
  parishId: "",
  purpose: "",
  notes: "",
  paymentMethod: "cash",
  transactionReference: "",
};

const giverName = (c: Contribution) =>
  c.member ? `${c.member.firstName} ${c.member.lastName}` : c.contributorName || t("contributions.generalCollection");

export default function ContributionsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const places = usePlaces(!!user);
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const [type, setType] = useState("");
  const [range, setRange] = useState({ startDate: "", endDate: "" });
  const filters = { ...place, type, ...range };
  const list = usePagedList<Contribution>("/contributions", { enabled: !!user, filters });
  const [summary, setSummary] = useState<Summary | null>(null);

  const [form, setForm] = useState(EMPTY);
  const [giver, setGiver] = useState<Giver>("member");
  const [memberLabel, setMemberLabel] = useState("");
  const [formPresbytery, setFormPresbytery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingReceipt, setEditingReceipt] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Contribution | null>(null);
  const [deleting, setDeleting] = useState(false);

  const key = JSON.stringify(filters);
  const loadSummary = () => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    api.get("/contributions/summary", { params }).then((r) => setSummary(r.data)).catch(() => setSummary(null));
  };
  useEffect(() => {
    if (user) loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, key]);

  const reload = () => {
    list.reload();
    loadSummary();
  };

  const can = (action: string) => authService.can("CONTRIBUTIONS", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditingId(null);
    const only = places.parishes.length === 1 ? places.parishes[0].id : "";
    setForm({ ...EMPTY, date: today(), type: type || "offering", parishId: place.parishId || only });
    setFormPresbytery(place.presbyteryId || places.presbyteryOf(place.parishId || only));
    setGiver("member");
    setMemberLabel("");
    setFormOpen(true);
  };

  const openEdit = (c: Contribution) => {
    setEditingId(c.id);
    setEditingReceipt(c.receiptNumber);
    setForm({
      amount: String(Number(c.amount)),
      type: c.type,
      date: c.date.slice(0, 10),
      memberId: c.memberId ?? "",
      contributorName: c.contributorName ?? "",
      parishId: c.parishId,
      purpose: c.purpose ?? "",
      notes: c.notes ?? "",
      paymentMethod: c.paymentMethod,
      transactionReference: c.transactionReference ?? "",
    });
    setGiver(c.memberId ? "member" : c.contributorName ? "other" : "anonymous");
    setMemberLabel(c.member ? `${c.member.firstName} ${c.member.lastName}` : "");
    setFormPresbytery(places.presbyteryOf(c.parishId));
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = clean({
        ...form,
        amount: Number(form.amount),
        memberId: giver === "member" ? form.memberId : "",
        contributorName: giver === "other" ? form.contributorName : "",
        transactionReference: form.paymentMethod === "cash" ? "" : form.transactionReference,
      });
      if (editingId) await api.patch(`/contributions/${editingId}`, payload);
      else await api.post("/contributions", payload);
      addToast(editingId ? t("contributions.contributionUpdated") : t("contributions.contributionRecorded"), "success");
      setFormOpen(false);
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/contributions/${toDelete.id}`);
      addToast(t("contributions.contributionDeleted"), "success");
      setToDelete(null);
      reload();
    } catch (err) {
      addToast(apiError(err, t("contributions.theRecordCouldNotBeDeleted")), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;

  const filtered = !!(list.query || type || place.presbyteryId || place.parishId || range.startDate || range.endDate);
  const topTypes = summary
    ? Object.entries(summary.byType)
        .filter(([, v]) => v.amount > 0)
        .sort((a, b) => b[1].amount - a[1].amount)
        .slice(0, 4)
    : [];

  return (
    <AppShell
      title={t("contributions.offeringsAndContributions")}
      subtitle={t("contributions.offeringsTithesAndOtherGiftsReceived")}
      actions={
        <>
          <DataTransfer module="contributions" canImport={false} canExport={can("DOWNLOAD")} pdf filters={filters} />
          {can("CREATE") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {t("contributions.recordAContribution")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {summary && (
          <Figures
            items={[
              { label: t("contributions.totalReceived"), value: fmtMoney(summary.totalAmount), note: t("contributions.giftsCount", { 0: fmtNum(summary.totalCount) }) },
              ...topTypes.map(([k, v]) => ({ label: tEnum("contributionType", k), value: fmtMoney(v.amount), note: fmtNum(v.count) })),
            ]}
          />
        )}

        <Panel flush>
          <Toolbar>
            <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchContributions")} className="md:w-72" />
            <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
            <Select value={type} onChange={(e) => setType(e.target.value)} aria-label={t("contributions.type")} className="md:w-44">
              <option value="">{t("list.allTypes")}</option>
              {enumOptions("contributionType").map((o) => (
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
          <Table phoneHide={[2, 3, 4, 5, 6]} label={t("contributions.offeringsAndContributions")}>
            <THead>
              <Th>{t("contributions.receipt")}</Th>
              <Th>{t("field.date")}</Th>
              <Th>{t("contributions.giver")}</Th>
              <Th>{t("contributions.type")}</Th>
              <Th>{t("common.parish")}</Th>
              <Th>{t("field.method")}</Th>
              <Th align="right">{t("contributions.amountRwf")}</Th>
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
                        icon={<Coins />}
                        title={t("list.noContributions")}
                        action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("contributions.recordAContribution")}</Button>}
                      />
                    )
                  }
                />
              ) : (
                list.items.map((c) => (
                  <Tr key={c.id}>
                    <Td className="figures text-ink-2">
                      {c.receiptNumber}
                      <PhoneOnly className="font-sans text-ink">{giverName(c)}</PhoneOnly>
                      <PhoneOnly className="mt-0">{fmtDate(c.date)}, {tEnum("contributionType", c.type)}</PhoneOnly>
                    </Td>
                    <Td>{fmtDate(c.date)}</Td>
                    <Td>
                      <div>{giverName(c)}</div>
                      {c.purpose && <div className="text-sm text-ink-2">{c.purpose}</div>}
                    </Td>
                    <Td>{tEnum("contributionType", c.type)}</Td>
                    <Td className="text-ink-2">{c.parish?.name ?? "—"}</Td>
                    <Td className="text-ink-2">
                      <div>{tEnum("paymentMethod", c.paymentMethod)}</div>
                      {c.transactionReference && <div className="figures text-sm">{c.transactionReference}</div>}
                    </Td>
                    <Td align="right" className="font-medium">{fmtMoney(c.amount, c.currency)}</Td>
                    <Td>
                      <RowActions
                        onEdit={can("UPDATE") ? () => openEdit(c) : undefined}
                        onDelete={can("DELETE") ? () => setToDelete(c) : undefined}
                      >
                        <IconButton
                          label={t("downloads.receipt")}
                          size="sm"
                          onClick={() => downloadFile(`/contributions/${c.id}/receipt.pdf`, `receipt-${c.receiptNumber}.pdf`).catch((err) => addToast(apiError(err), "error"))}
                        >
                          <FileDown className="h-4 w-4" />
                        </IconButton>
                      </RowActions>
                    </Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
          <Pagination {...list.pager} />
        </Panel>
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? t("contributions.editContribution") : t("contributions.recordAContribution")}
        description={editingId ? editingReceipt : t("contributions.receiptAuto")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("contributions.saveContribution")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("contributions.contribution")}>
            <FieldRow cols={3}>
              <Field label={t("contributions.amountRwf")} required>
                <Input type="number" min={1} step="any" inputMode="decimal" value={form.amount} onChange={set("amount")} required className="figures" />
              </Field>
              <Field label={t("contributions.type")} required>
                <Select value={form.type} onChange={set("type")}>
                  {enumOptions("contributionType").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("contributions.dateReceived")} required>
                <Input type="date" value={form.date} onChange={set("date")} max={today()} required />
              </Field>
            </FieldRow>
            <PlaceFields
              places={places}
              presbyteryId={formPresbytery}
              parishId={form.parishId}
              onChange={(v) => {
                setFormPresbytery(v.presbyteryId);
                setForm((f) => ({ ...f, parishId: v.parishId }));
              }}
            />
            <Field label={t("field.purpose")}>
              <Input value={form.purpose} onChange={set("purpose")} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t("contributions.giver")}>
            <Segmented
              label={t("contributions.giver")}
              value={giver}
              onChange={setGiver}
              items={[
                { value: "member", label: t("contributions.giverMember") },
                { value: "other", label: t("contributions.giverOther") },
                { value: "anonymous", label: t("contributions.giverAnonymous") },
              ]}
            />
            {giver === "member" && (
              <Field label={t("common.member")} required>
                <RecordPicker<MemberRow>
                  path="/members"
                  value={form.memberId}
                  selectedLabel={memberLabel}
                  filters={{ parishId: form.parishId || undefined }}
                  onChange={(id, row) => {
                    setForm((f) => ({ ...f, memberId: id, parishId: f.parishId || row?.parishId || "" }));
                    setMemberLabel(row ? `${row.firstName} ${row.lastName}` : "");
                    if (row && !form.parishId) setFormPresbytery(places.presbyteryOf(row.parishId));
                  }}
                  label={(m) => `${m.firstName} ${m.lastName}`}
                  detail={(m) => [m.membershipNumber, m.parish?.name].filter(Boolean).join(", ")}
                />
              </Field>
            )}
            {giver === "other" && (
              <Field label={t("contributions.nameOfTheGiverIfNot")} required>
                <Input value={form.contributorName} onChange={set("contributorName")} required />
              </Field>
            )}
          </FieldGroup>

          <FieldGroup title={t("contributions.payment")}>
            <FieldRow>
              <Field label={t("field.method")} required>
                <Select value={form.paymentMethod} onChange={set("paymentMethod")}>
                  {enumOptions("paymentMethod").filter((o) => o.value !== "cheque").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              {form.paymentMethod !== "cash" ? (
                <Field label={t("contributions.transactionReferenceMobileMoneyBankOr")}>
                  <Input value={form.transactionReference} onChange={set("transactionReference")} />
                </Field>
              ) : (
                <div />
              )}
            </FieldRow>
            <Field label={t("contributions.notes")}>
              <Textarea value={form.notes} onChange={set("notes")} placeholder={t("contributions.anythingWorthNoting")} />
            </Field>
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("contributions.deleteContribution")}
        message={t("contributions.deleteThisContributionRemovingMoneyRecords")}
        confirmLabel={t("contributions.delete")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
