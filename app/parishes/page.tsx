"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Church, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DataTransfer, RowActions } from "@/components/DataTransfer";
import { PersonField } from "@/components/PersonField";
import { useToast } from "@/components/ToastProvider";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  Input,
  Modal,
  Pagination,
  Panel,
  SearchInput,
  SearchSelect,
  Select,
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Th,
  Toolbar,
  Tr,
  Textarea, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { fmtNum, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useEditParam } from "@/lib/useEditParam";
import { itemsOf, usePagedList } from "@/lib/usePagedList";

interface Parish {
  id: string;
  name: string;
  code: string;
  description?: string;
  presbyteryId: string;
  location?: string;
  district?: string;
  sector?: string;
  pastorId?: string | null;
  administratorId?: string | null;
  pastorName?: string;
  pastorEmail?: string;
  pastorPhone?: string;
  administratorName?: string;
  churchAddress?: string;
  churchPhone?: string;
  churchEmail?: string;
  foundedDate?: string;
  kind?: "parish" | "sub_parish";
  parentParishId?: string | null;
  totalCommunities: number;
  totalMembers: number;
  presbytery?: { id: string; name: string };
}

type Option = { id: string; name: string };
type MotherOption = Option & { presbyteryId: string };

const EMPTY = {
  name: "",
  presbyteryId: "",
  kind: "parish",
  parentParishId: "",
  description: "",
  district: "",
  sector: "",
  location: "",
  pastorId: "",
  administratorId: "",
  pastorName: "",
  pastorPhone: "",
  pastorEmail: "",
  administratorName: "",
  churchAddress: "",
  churchPhone: "",
  churchEmail: "",
  foundedDate: "",
};

export default function ParishesPage() {
  const router = useRouter();
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [presbyteryId, setPresbyteryId] = useState("");
  const list = usePagedList<Parish>("/parishes", { enabled: !!user, filters: { presbyteryId } });
  const [presbyteries, setPresbyteries] = useState<Option[]>([]);
  const [mothers, setMothers] = useState<MotherOption[]>([]);

  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Parish | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    api.get("/presbyteries").then((r) => setPresbyteries(itemsOf<Option>(r.data))).catch(() => undefined);
    api.get("/parishes", { params: { kind: "parish" } }).then((r) => setMothers(itemsOf<MotherOption>(r.data))).catch(() => undefined);
  }, [user]);

  const can = (action: string) => authService.can("PARISHES", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditingId(null);
    setForm({ ...EMPTY, presbyteryId });
    setFormOpen(true);
  };

  const openEdit = (p: Parish) => {
    setEditingId(p.id);
    setEditingCode(p.code);
    setForm(
      Object.fromEntries(
        Object.keys(EMPTY).map((k) => [k, k === "foundedDate" ? (p.foundedDate ?? "").slice(0, 10) : ((p as any)[k] ?? "")]),
      ) as typeof EMPTY,
    );
    setFormOpen(true);
  };

  useEditParam<Parish>("/parishes", !!user, openEdit);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.patch(`/parishes/${editingId}`, { ...clean(form), pastorId: form.pastorId || null, administratorId: form.administratorId || null });
        addToast(t("parishes.parishUpdated", { 0: form.name }), "success");
      } else {
        await api.post("/parishes", clean(form));
        addToast(t("parishes.parishAdded", { 0: form.name }), "success");
      }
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
      await api.delete(`/parishes/${toDelete.id}`);
      addToast(t("parishes.parishDeleted"), "success");
      setToDelete(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;

  const filtered = !!(list.query || presbyteryId);

  return (
    <AppShell
      title={t("common.parishes")}
      subtitle={t("parishes.subtitle")}
      actions={
        <>
          <DataTransfer module="parishes" onImported={list.reload} canImport={can("UPLOAD")} canExport={can("DOWNLOAD")} filters={{ presbyteryId }} />
          {can("CREATE") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {t("parishes.addAParish")}
            </Button>
          )}
        </>
      }
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchParishes")} className="md:w-80" />
          {presbyteries.length > 1 && (
            <SearchSelect
              aria-label={t("common.presbytery")}
              value={presbyteryId}
              onChange={setPresbyteryId}
              options={presbyteries.map((p) => ({ value: p.id, label: p.name }))}
              emptyLabel={t("list.allPresbyteries")}
              className="md:w-56"
            />
          )}
        </Toolbar>
        <Table phoneHide={[2, 3, 4, 5]} label={t("common.parishes")}>
          <THead>
            <Th>{t("common.parishName")}</Th>
            <Th>{t("common.presbytery")}</Th>
            <Th>{t("parishes.pastor")}</Th>
            <Th>{t("field.district")}</Th>
            <Th align="right">{t("common.communities")}</Th>
            <Th align="right">{t("common.members")}</Th>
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
                      icon={<Church />}
                      title={t("list.noParishes")}
                      action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("parishes.addAParish")}</Button>}
                    />
                  )
                }
              />
            ) : (
              list.items.map((p) => (
                <Tr key={p.id} onClick={() => router.push(`/parishes/${p.id}`)}>
                  <Td>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-sm text-ink-3">{p.code}</div>
                    <PhoneOnly>{p.presbytery?.name ?? "—"}</PhoneOnly>
                    {p.kind === "sub_parish" && (
                      <div className="text-sm text-ink-2">{t("parishes.subParishOf", { 0: mothers.find((m) => m.id === p.parentParishId)?.name ?? "—" })}</div>
                    )}
                  </Td>
                  <Td className="text-ink-2">{p.presbytery?.name ?? "—"}</Td>
                  <Td>{p.pastorName || <span className="text-ink-3">{t("parishes.notAssigned")}</span>}</Td>
                  <Td className="text-ink-2">{[p.sector, p.district].filter(Boolean).join(", ") || "—"}</Td>
                  <Td align="right">{fmtNum(p.totalCommunities)}</Td>
                  <Td align="right">{fmtNum(p.totalMembers)}</Td>
                  <Td>
                    <RowActions
                      onEdit={can("UPDATE") ? () => openEdit(p) : undefined}
                      onDelete={can("DELETE") ? () => setToDelete(p) : undefined}
                    />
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
        title={editingId ? t("parishes.editParish") : t("parishes.newParish")}
        description={editingId ? t("codes.code", { 0: editingCode }) : t("parishes.theParishCodeIsCreatedAutomatically")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{editingId ? t("parishes.save") : t("parishes.addParish")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("parishes.identity")}>
            <FieldRow>
              <Field label={t("common.parishName")} required>
                <Input value={form.name} onChange={set("name")} placeholder={t("parishes.eGKiyovu")} required />
              </Field>
              <Field label={t("common.presbytery")} required>
                <SearchSelect
                  value={form.presbyteryId}
                  onChange={(v) => setForm((f) => ({ ...f, presbyteryId: v, parentParishId: "" }))}
                  options={presbyteries.map((p) => ({ value: p.id, label: p.name }))}
                  placeholder={t("parishes.chooseThePresbytery")}
                />
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("parishes.kind")} hint={t("parishes.kindHint")}>
                <Select value={form.kind} onChange={set("kind")}>
                  <option value="parish">{t("parishes.kindParish")}</option>
                  <option value="sub_parish">{t("parishes.kindSubParish")}</option>
                </Select>
              </Field>
              {form.kind === "sub_parish" ? (
                <Field label={t("parishes.motherParish")} required>
                  <SearchSelect
                    value={form.parentParishId}
                    onChange={(v) => setForm((f) => ({ ...f, parentParishId: v }))}
                    options={mothers.filter((m) => m.presbyteryId === form.presbyteryId && m.id !== editingId).map((m) => ({ value: m.id, label: m.name }))}
                    placeholder={form.presbyteryId ? t("parishes.chooseMotherParish") : t("parishes.chooseThePresbyteryFirst")}
                    disabled={!form.presbyteryId}
                  />
                </Field>
              ) : (
                <Field label={t("field.foundedOn")}>
                  <Input type="date" value={form.foundedDate} onChange={set("foundedDate")} />
                </Field>
              )}
            </FieldRow>
            {form.kind === "sub_parish" && (
              <FieldRow>
                <Field label={t("field.foundedOn")}>
                  <Input type="date" value={form.foundedDate} onChange={set("foundedDate")} />
                </Field>
                <div />
              </FieldRow>
            )}
            <Field label={t("parishes.shortHistory")}>
              <Textarea value={form.description} onChange={set("description")} placeholder={t("parishes.optionalTheParishSStoryAnd")} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t("parishes.location")}>
            <FieldRow>
              <Field label={t("field.district")}>
                <Input value={form.district} onChange={set("district")} />
              </Field>
              <Field label={t("field.sector")}>
                <Input value={form.sector} onChange={set("sector")} />
              </Field>
            </FieldRow>
            <Field label={t("parishes.address")}>
              <Input value={form.location} onChange={set("location")} placeholder={t("parishes.cellVillageOrStreet")} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t("parishes.parishPastor")}>
            <PersonField
              key={`pastor-${editingId ?? "new"}`}
              label={t("parishes.pastor")}
              presbyteryId={form.presbyteryId || undefined}
              withContacts
              placeholder={t("parishes.fullNameOfThePastor")}
              value={{ id: form.pastorId, name: form.pastorName, phone: form.pastorPhone, email: form.pastorEmail }}
              onChange={(v) => setForm((f) => ({ ...f, pastorId: v.id, pastorName: v.name, pastorPhone: v.phone ?? "", pastorEmail: v.email ?? "" }))}
            />
            <PersonField
              key={`admin-${editingId ?? "new"}`}
              label={t("field.administrator")}
              presbyteryId={form.presbyteryId || undefined}
              value={{ id: form.administratorId, name: form.administratorName }}
              onChange={(v) => setForm((f) => ({ ...f, administratorId: v.id, administratorName: v.name }))}
            />
          </FieldGroup>

          <FieldGroup title={t("field.contact")}>
            <Field label={t("common.officeAddress")}>
              <Input value={form.churchAddress} onChange={set("churchAddress")} />
            </Field>
            <FieldRow>
              <Field label={t("field.phone")}>
                <Input type="tel" value={form.churchPhone} onChange={set("churchPhone")} placeholder="+250 7…" />
              </Field>
              <Field label={t("field.email")}>
                <Input type="email" value={form.churchEmail} onChange={set("churchEmail")} placeholder={t("parishes.parishEprRw")} />
              </Field>
            </FieldRow>
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("parishes.deleteParish")}
        message={t("parishes.deleteThisParishItsCommunitiesAnd")}
        confirmLabel={t("parishes.deleteForGood")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
