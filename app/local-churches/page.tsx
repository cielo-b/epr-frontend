"use client";

import { useState } from "react";
import { Landmark, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { PersonField } from "@/components/PersonField";
import { useToast } from "@/components/ToastProvider";
import {
  Button, ConfirmDialog, EmptyState, Field, FieldGroup, FieldRow, Input, Modal, Pagination, Panel, SearchInput, TBody, THead, Table, TableState, Td, Th, Toolbar, Tr, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { fmtNum, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface LocalChurch {
  id: string;
  name: string;
  code: string;
  parishId: string;
  parish?: { name: string };
  sector?: string;
  cell?: string;
  village?: string;
  leaderId?: string | null;
  leaderName?: string;
  leaderPhone?: string;
  worshipTime?: string;
  seats?: number | null;
  totalCommunities?: number;
}

const EMPTY = { name: "", parishId: "", leaderId: "", sector: "", cell: "", village: "", leaderName: "", leaderPhone: "", worshipTime: "", seats: "" };

/** Local churches (chapels): the places of worship of a parish, between the parish and its communities. */
export default function LocalChurchesPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const list = usePagedList<LocalChurch>("/local-churches", { enabled: !!user, filters: place });
  const places = usePlaces(!!user);
  const [formPresbytery, setFormPresbytery] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<LocalChurch | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<LocalChurch | null>(null);
  const [deleting, setDeleting] = useState(false);

  const can = (a: string) => authService.can("COMMUNITIES", a);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    const only = places.parishes.length === 1 ? places.parishes[0].id : "";
    setEditing(null);
    setForm({ ...EMPTY, parishId: place.parishId || only });
    setFormPresbytery(place.presbyteryId || places.presbyteryOf(place.parishId || only));
    setFormOpen(true);
  };
  const openEdit = (lc: LocalChurch) => {
    setEditing(lc);
    setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, String((lc as any)[k] ?? "")])) as typeof EMPTY);
    setFormPresbytery(places.presbyteryOf(lc.parishId));
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body = { ...clean(form), seats: form.seats ? Number(form.seats) : undefined, leaderId: form.leaderId || null };
    try {
      if (editing) await api.patch(`/local-churches/${editing.id}`, body);
      else await api.post("/local-churches", body);
      addToast(editing ? t("localChurches.updated") : t("localChurches.added"), "success");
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
      await api.delete(`/local-churches/${toDelete.id}`);
      addToast(t("localChurches.deleted"), "success");
      setToDelete(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;
  const filtered = !!(list.query || place.parishId || place.presbyteryId);
  return (
    <AppShell
      title={t("localChurches.title")}
      subtitle={t("localChurches.subtitle")}
      actions={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("localChurches.add")}</Button>}
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("localChurches.search")} className="md:w-72" />
          <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
        </Toolbar>
        <Table phoneHide={[2, 3, 4, 5]} label={t("localChurches.title")}>
          <THead>
            <Th>{t("localChurches.name")}</Th>
            <Th>{t("common.parish")}</Th>
            <Th>{t("common.leader")}</Th>
            <Th>{t("localChurches.worshipTime")}</Th>
            <Th align="right">{t("common.communities")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={6} loading />
            ) : !list.items.length ? (
              <TableState
                colSpan={6}
                empty={filtered ? t("common.noResults") : (
                  <EmptyState
                    icon={<Landmark />}
                    title={t("localChurches.none")}
                    description={t("localChurches.emptyHint")}
                    action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("localChurches.add")}</Button>}
                  />
                )}
              />
            ) : (
              list.items.map((lc) => (
                <Tr key={lc.id} onClick={can("UPDATE") ? () => openEdit(lc) : undefined}>
                  <Td>
                    <div className="font-medium">{lc.name}</div>
                    <div className="text-sm text-ink-3">{lc.code}</div>
                    <PhoneOnly>{lc.parish?.name ?? "—"}</PhoneOnly>
                  </Td>
                  <Td className="text-ink-2">{lc.parish?.name ?? "—"}</Td>
                  <Td>
                    {lc.leaderName ? (
                      <>
                        <div>{lc.leaderName}</div>
                        {lc.leaderPhone && <div className="text-sm text-ink-2">{lc.leaderPhone}</div>}
                      </>
                    ) : <span className="text-ink-3">—</span>}
                  </Td>
                  <Td className="text-ink-2">{lc.worshipTime || "—"}</Td>
                  <Td align="right">{fmtNum(lc.totalCommunities ?? 0)}</Td>
                  <Td>
                    <RowActions onEdit={can("UPDATE") ? () => openEdit(lc) : undefined} onDelete={can("DELETE") ? () => setToDelete(lc) : undefined} />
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
        title={editing ? t("localChurches.edit") : t("localChurches.new")}
        description={editing ? t("codes.code", { 0: editing.code }) : t("localChurches.codeHint")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{editing ? t("localChurches.save") : t("localChurches.add")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("form.identity")}>
            <Field label={t("localChurches.name")} required>
              <Input value={form.name} onChange={set("name")} required />
            </Field>
            <PlaceFields
              places={places}
              presbyteryId={formPresbytery}
              parishId={form.parishId}
              onChange={(v) => {
                setFormPresbytery(v.presbyteryId);
                setForm((f) => ({ ...f, parishId: v.parishId }));
              }}
            />
          </FieldGroup>
          <FieldGroup title={t("common.location")}>
            <FieldRow cols={3}>
              <Field label={t("field.sector")}><Input value={form.sector} onChange={set("sector")} /></Field>
              <Field label={t("field.cell")}><Input value={form.cell} onChange={set("cell")} /></Field>
              <Field label={t("field.village")}><Input value={form.village} onChange={set("village")} /></Field>
            </FieldRow>
          </FieldGroup>
          <FieldGroup title={t("localChurches.life")}>
            <PersonField
              key={editing?.id ?? "new"}
              label={t("common.leaderSName")}
              presbyteryId={formPresbytery || undefined}
              value={{ id: form.leaderId, name: form.leaderName, phone: form.leaderPhone }}
              onChange={(v) => setForm((f) => ({ ...f, leaderId: v.id, leaderName: v.name, leaderPhone: v.phone ?? "" }))}
            />
            {!form.leaderId && (
              <Field label={t("common.leaderSPhone")}><Input type="tel" value={form.leaderPhone} onChange={set("leaderPhone")} placeholder="+250 7…" /></Field>
            )}
            <FieldRow>
              <Field label={t("localChurches.worshipTime")} hint={t("localChurches.worshipTimeHint")}><Input value={form.worshipTime} onChange={set("worshipTime")} /></Field>
              <Field label={t("localChurches.seats")}><Input type="number" min={0} value={form.seats} onChange={set("seats")} /></Field>
            </FieldRow>
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("localChurches.delete")}
        message={t("localChurches.deleteMessage", { 0: toDelete?.name ?? "" })}
        confirmLabel={t("localChurches.delete")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
