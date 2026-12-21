"use client";

import { useEffect, useState } from "react";
import { BookOpen, FileText, Plus, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CertificateCopies } from "@/components/CertificateCopies";
import { RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { useToast } from "@/components/ToastProvider";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  IconButton,
  Input,
  Modal,
  Pagination,
  Panel,
  RecordPicker,
  SearchInput,
  SearchSelect,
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
import { downloadFile } from "@/lib/files";
import { endTask, startTask } from "@/lib/usage";
import { apiError, clean } from "@/lib/forms";
import { enumOptions, fmtDate, getLang, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { itemsOf, usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface Sacrament {
  id: string;
  type: string;
  date: string;
  memberId: string;
  memberName?: string;
  parishId: string;
  clergyId?: string;
  clergyName?: string;
  location?: string;
  certificateNumber: string;
  fatherName?: string;
  motherName?: string;
  godparentNames?: string;
  sponsorName?: string;
  confirmationName?: string;
  spouseName?: string;
  witnessNames?: string;
  deathDate?: string;
  burialPlace?: string;
  notes?: string;
  member?: { firstName: string; lastName: string; membershipNumber?: string };
  parish?: { name: string };
}

type MemberRow = { id: string; firstName: string; lastName: string; membershipNumber: string; parish?: { name: string } };
type ClergyRow = { id: string; firstName: string; lastName: string };

/** Fields that belong to one kind of record only. */
const SPECIFIC: Record<string, string[]> = {
  baptism: ["fatherName", "motherName", "godparentNames"],
  confirmation: ["sponsorName", "confirmationName"],
  marriage: ["spouseName", "witnessNames"],
  holy_communion: [],
  funeral: ["deathDate", "burialPlace"],
};
const ALL_SPECIFIC = Object.values(SPECIFIC).flat();

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  type: "baptism",
  date: today(),
  memberId: "",
  parishId: "",
  clergyId: "",
  clergyName: "",
  location: "",
  fatherName: "",
  motherName: "",
  godparentNames: "",
  sponsorName: "",
  confirmationName: "",
  spouseName: "",
  witnessNames: "",
  deathDate: "",
  burialPlace: "",
  notes: "",
};

const memberName = (s: Sacrament) => (s.member ? `${s.member.firstName} ${s.member.lastName}` : s.memberName ?? "—");

export default function SacramentsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [type, setType] = useState("");
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const list = usePagedList<Sacrament>("/sacraments", { enabled: !!user, filters: { type, ...place } });
  const places = usePlaces(!!user);
  const [formPresbytery, setFormPresbytery] = useState("");
  const [clergy, setClergy] = useState<ClergyRow[]>([]);

  const [form, setForm] = useState(EMPTY);
  const [memberLabel, setMemberLabel] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Sacrament | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    // The clergy list needs its own permission; without it the minister is typed in.
    api.get("/clergy").then((r) => setClergy(itemsOf<ClergyRow>(r.data))).catch(() => setClergy([]));
  }, [user]);

  const can = (action: string) => authService.can("SACRAMENTS", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditingId(null);
    const only = places.parishes.length === 1 ? places.parishes[0].id : "";
    setForm({ ...EMPTY, date: today(), type: type || "baptism", parishId: place.parishId || only });
    setFormPresbytery(place.presbyteryId || places.presbyteryOf(place.parishId || only));
    setMemberLabel("");
    setFormOpen(true);
  };

  const openEdit = (s: Sacrament) => {
    setEditingId(s.id);
    setForm(
      Object.fromEntries(
        Object.keys(EMPTY).map((k) => {
          const v = (s as any)[k] ?? "";
          if (k === "clergyName") return [k, s.clergyId ? "" : v];
          return [k, k === "date" || k === "deathDate" ? String(v).slice(0, 10) : v];
        }),
      ) as typeof EMPTY,
    );
    setMemberLabel(memberName(s));
    setFormPresbytery(places.presbyteryOf(s.parishId));
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Only the fields of this kind of record are sent; names are filled in by the server.
      const payload = clean(
        Object.fromEntries(Object.entries(form).filter(([k]) => !ALL_SPECIFIC.includes(k) || SPECIFIC[form.type]?.includes(k))),
      );
      if (editingId) await api.patch(`/sacraments/${editingId}`, payload);
      else await api.post("/sacraments", payload);
      addToast(editingId ? t("sacraments.sacramentRecordUpdated") : t("sacraments.sacramentRecordedInTheRegister"), "success");
      setFormOpen(false);
      list.reload();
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
      await api.delete(`/sacraments/${toDelete.id}`);
      addToast(t("sacraments.recordDeleted"), "success");
      setToDelete(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  // The printed copies of one certificate, with their check codes.
  const [copiesOf, setCopiesOf] = useState<Sacrament | null>(null);

  /** The certificate is made by the server as a PDF, in the reader's language. */
  const certificate = (s: Sacrament) =>
    downloadFile(`/sacraments/${s.id}/certificate?lang=${getLang()}`, `${s.certificateNumber}.pdf`, true)
      .then(() => endTask("certificate"))
      .catch((err) => addToast(apiError(err), "error"));

  // A certificate is timed from opening this page (to find the record) to having the PDF.
  useEffect(() => startTask("certificate"), []);

  if (!user) return null;

  const filtered = !!(list.query || type || place.presbyteryId || place.parishId);

  return (
    <AppShell
      title={t("common.sacramentRecords")}
      subtitle={t("sacraments.registerOfTheSacramentsCelebratedIn")}
      actions={
        can("CREATE") && (
          <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
            {t("sacraments.newRecord")}
          </Button>
        )
      }
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchSacraments")} className="md:w-80" />
          <Select value={type} onChange={(e) => setType(e.target.value)} aria-label={t("sacraments.sacrament")} className="md:w-48">
            <option value="">{t("sacraments.allSacraments")}</option>
            {enumOptions("sacramentType").map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
          <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
        </Toolbar>
        <Table phoneHide={[3, 4, 5, 6]} label={t("common.sacramentRecords")}>
          <THead>
            <Th>{t("sacraments.sacrament")}</Th>
            <Th>{t("sacraments.member")}</Th>
            <Th>{t("field.date")}</Th>
            <Th>{t("common.parish")}</Th>
            <Th>{t("sacraments.minister")}</Th>
            <Th>{t("sacraments.certificateNo")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={7} loading />
            ) : !list.items.length ? (
              <TableState
                colSpan={7}
                empty={
                  filtered ? (
                    t("common.noResults")
                  ) : (
                    <EmptyState
                      icon={<BookOpen />}
                      title={t("list.noSacraments")}
                      action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("sacraments.newRecord")}</Button>}
                    />
                  )
                }
              />
            ) : (
              list.items.map((s) => (
                <Tr key={s.id}>
                  <Td className="font-medium">
                    {tEnum("sacramentType", s.type)}
                    <PhoneOnly className="font-normal">{fmtDate(s.date)}</PhoneOnly>
                  </Td>
                  <Td>
                    <div>{memberName(s)}</div>
                    {s.type === "marriage" && s.spouseName && <div className="text-sm text-ink-2">{s.spouseName}</div>}
                  </Td>
                  <Td>{fmtDate(s.date)}</Td>
                  <Td className="text-ink-2">{s.parish?.name ?? "—"}</Td>
                  <Td className="text-ink-2">{s.clergyName || "—"}</Td>
                  <Td className="figures text-ink-2">{s.certificateNumber}</Td>
                  <Td>
                    <RowActions
                      onEdit={can("UPDATE") ? () => openEdit(s) : undefined}
                      onDelete={can("DELETE") ? () => setToDelete(s) : undefined}
                    >
                      <IconButton label={t("sacraments.certificatePdf")} size="sm" onClick={() => certificate(s)}>
                        <FileText className="h-4 w-4" />
                      </IconButton>
                      <IconButton label={t("copies.table")} size="sm" onClick={() => setCopiesOf(s)}>
                        <ShieldCheck className="h-4 w-4" />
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? t("sacraments.editRecord") : t("sacraments.newRecord")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("sacraments.saveRecord")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("sacraments.sacramentRecord")}>
            <FieldRow>
              <Field label={t("sacraments.sacrament")} required>
                <Select value={form.type} onChange={set("type")}>
                  {enumOptions("sacramentType").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("field.date")} required>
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
            <Field
              label={t("sacraments.memberWhoReceivedIt")}
              required
              hint={form.type === "funeral" ? t("sacraments.savingAFuneralRecordMarksThe") : undefined}
            >
              <RecordPicker<MemberRow>
                path="/members"
                value={form.memberId}
                selectedLabel={memberLabel}
                filters={{ parishId: form.parishId || undefined }}
                onChange={(id, row) => {
                  const parish = (row as any)?.parishId;
                  setForm((f) => ({ ...f, memberId: id, parishId: f.parishId || parish || "" }));
                  if (parish && !form.parishId) setFormPresbytery(places.presbyteryOf(parish));
                  setMemberLabel(row ? `${row.firstName} ${row.lastName}` : "");
                }}
                label={(m) => `${m.firstName} ${m.lastName}`}
                detail={(m) => [m.membershipNumber, m.parish?.name].filter(Boolean).join(", ")}
                placeholder={t("sacraments.chooseAMember")}
              />
            </Field>
            <Field label={t("sacraments.placeChurchOrChapel")}>
              <Input value={form.location} onChange={set("location")} />
            </Field>
            <FieldRow>
              <Field label={t("sacraments.ministerWhoCelebratedIt")}>
                {clergy.length ? (
                  <SearchSelect
                    value={form.clergyId}
                    onChange={(v) => setForm((f) => ({ ...f, clergyId: v, clergyName: "" }))}
                    options={clergy.map((c) => ({ value: c.id, label: `${c.firstName} ${c.lastName}` }))}
                    emptyLabel={t("sacraments.someoneNotInTheList")}
                  />
                ) : (
                  <Input value={form.clergyName} onChange={set("clergyName")} placeholder={t("sacraments.fullNameOfTheMinister")} />
                )}
              </Field>
              {clergy.length > 0 && !form.clergyId ? (
                <Field label={t("sacraments.fullNameOfTheMinister")}>
                  <Input value={form.clergyName} onChange={set("clergyName")} />
                </Field>
              ) : (
                <div />
              )}
            </FieldRow>
          </FieldGroup>

          {form.type !== "holy_communion" && (
            <FieldGroup title={t("sacraments.detailsForThisSacrament")}>
              {form.type === "baptism" && (
                <>
                  <FieldRow>
                    <Field label={t("sacraments.fatherSName")}>
                      <Input value={form.fatherName} onChange={set("fatherName")} />
                    </Field>
                    <Field label={t("sacraments.motherSName")}>
                      <Input value={form.motherName} onChange={set("motherName")} />
                    </Field>
                  </FieldRow>
                  <Field label={t("sacraments.godparentsSeparateNamesWithCommas")}>
                    <Input value={form.godparentNames} onChange={set("godparentNames")} />
                  </Field>
                </>
              )}
              {form.type === "confirmation" && (
                <FieldRow>
                  <Field label={t("sacraments.sponsorSName")}>
                    <Input value={form.sponsorName} onChange={set("sponsorName")} />
                  </Field>
                  <Field label={t("sacraments.confirmationName")}>
                    <Input value={form.confirmationName} onChange={set("confirmationName")} />
                  </Field>
                </FieldRow>
              )}
              {form.type === "marriage" && (
                <>
                  <Field label={t("sacraments.spouseSName")}>
                    <Input value={form.spouseName} onChange={set("spouseName")} />
                  </Field>
                  <Field label={t("sacraments.witnessesSeparateNamesWithCommas")}>
                    <Input value={form.witnessNames} onChange={set("witnessNames")} />
                  </Field>
                </>
              )}
              {form.type === "funeral" && (
                <FieldRow>
                  <Field label={t("sacraments.dateOfDeath")}>
                    <Input type="date" value={form.deathDate} onChange={set("deathDate")} max={today()} />
                  </Field>
                  <Field label={t("sacraments.placeOfBurial")}>
                    <Input value={form.burialPlace} onChange={set("burialPlace")} />
                  </Field>
                </FieldRow>
              )}
            </FieldGroup>
          )}

          <Field label={t("field.notes")}>
            <Textarea value={form.notes} onChange={set("notes")} />
          </Field>
        </div>
      </Modal>

      <CertificateCopies sacrament={copiesOf} canWithdraw={can("UPDATE")} onClose={() => setCopiesOf(null)} />

      <ConfirmDialog
        open={!!toDelete}
        title={t("sacraments.deleteSacramentRecord")}
        message={t("sacraments.deleteThisRecordFromTheRegister")}
        confirmLabel={t("sacraments.deleteRecord")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
