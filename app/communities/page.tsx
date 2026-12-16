"use client";

import { useState } from "react";
import { Plus, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { PersonField } from "@/components/PersonField";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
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
import { usePagedList } from "@/lib/usePagedList";
import { useLocalChurches, usePlaces } from "@/lib/usePlaces";

interface Community {
  id: string;
  name: string;
  code: string;
  description?: string;
  parishId: string;
  location?: string;
  sector?: string;
  cell?: string;
  village?: string;
  leaderName?: string;
  leaderPhone?: string;
  leaderEmail?: string;
  assistantLeaderName?: string;
  totalMembers: number;
  isActive: boolean;
  parish?: { id: string; name: string };
}

const EMPTY = {
  name: "",
  parishId: "",
  localChurchId: "",
  description: "",
  sector: "",
  cell: "",
  village: "",
  location: "",
  leaderId: "",
  assistantLeaderId: "",
  leaderName: "",
  leaderPhone: "",
  leaderEmail: "",
  assistantLeaderName: "",
};

export default function CommunitiesPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const list = usePagedList<Community>("/communities", { enabled: !!user, filters: place });
  const places = usePlaces(!!user);
  const [formPresbytery, setFormPresbytery] = useState("");
  const [form, setForm] = useState(EMPTY);
  const localChurches = useLocalChurches(form.parishId || undefined);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Community | null>(null);
  const [deleting, setDeleting] = useState(false);

  const can = (action: string) => authService.can("COMMUNITIES", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditingId(null);
    const only = places.parishes.length === 1 ? places.parishes[0].id : "";
    setForm({ ...EMPTY, parishId: place.parishId || only });
    setFormPresbytery(place.presbyteryId || places.presbyteryOf(place.parishId || only));
    setEditingCode("");
    setFormOpen(true);
  };

  const openEdit = (c: Community) => {
    setEditingId(c.id);
    setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, (c as any)[k] ?? ""])) as typeof EMPTY);
    setFormPresbytery(places.presbyteryOf(c.parishId));
    setEditingCode(c.code);
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { ...clean(form), localChurchId: form.localChurchId || null, leaderId: form.leaderId || null, assistantLeaderId: form.assistantLeaderId || null };
      if (editingId) await api.patch(`/communities/${editingId}`, body);
      else await api.post("/communities", body);
      addToast(editingId ? t("communities.communityUpdated") : t("communities.communityAdded"), "success");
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
      await api.delete(`/communities/${toDelete.id}`);
      addToast(t("communities.communityDeleted"), "success");
      setToDelete(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err, t("communities.theCommunityCouldNotBeDeleted")), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;

  const filtered = !!(list.query || place.presbyteryId || place.parishId);

  return (
    <AppShell
      title={t("communities.communities")}
      subtitle={t("communities.subtitle")}
      actions={
        can("CREATE") && (
          <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
            {t("communities.addACommunity")}
          </Button>
        )
      }
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchCommunities")} className="md:w-80" />
          <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
        </Toolbar>
        <Table phoneHide={[2, 3, 4, 6]} label={t("communities.communities")}>
          <THead>
            <Th>{t("common.communityName")}</Th>
            <Th>{t("common.parish")}</Th>
            <Th>{t("common.leader")}</Th>
            <Th>{t("common.location")}</Th>
            <Th align="right">{t("common.members")}</Th>
            <Th>{t("common.status")}</Th>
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
                      icon={<Users />}
                      title={t("list.noCommunities")}
                      action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("communities.addACommunity")}</Button>}
                    />
                  )
                }
              />
            ) : (
              list.items.map((c) => (
                <Tr key={c.id}>
                  <Td>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-sm text-ink-3">{c.code}</div>
                    <PhoneOnly>{c.parish?.name ?? "—"}</PhoneOnly>
                  </Td>
                  <Td className="text-ink-2">{c.parish?.name ?? "—"}</Td>
                  <Td>
                    {c.leaderName ? (
                      <>
                        <div>{c.leaderName}</div>
                        {c.leaderPhone && <div className="text-sm text-ink-2">{c.leaderPhone}</div>}
                      </>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td className="text-ink-2">{[c.village, c.cell, c.sector].filter(Boolean).join(", ") || "—"}</Td>
                  <Td align="right">{fmtNum(c.totalMembers)}</Td>
                  <Td>
                    <Badge tone={c.isActive ? "ok" : "neutral"}>{c.isActive ? t("common.active") : t("common.inactive")}</Badge>
                  </Td>
                  <Td>
                    <RowActions
                      onEdit={can("UPDATE") ? () => openEdit(c) : undefined}
                      onDelete={can("DELETE") ? () => setToDelete(c) : undefined}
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
        title={editingId ? t("communities.editCommunity") : t("communities.newCommunity")}
        description={editingId ? t("codes.code", { 0: editingCode }) : t("codes.communityAuto")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{editingId ? t("communities.save") : t("communities.addACommunity")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("form.identity")}>
            <Field label={t("common.communityName")} required>
              <Input value={form.name} onChange={set("name")} required />
            </Field>
            <PlaceFields
              places={places}
              presbyteryId={formPresbytery}
              parishId={form.parishId}
              onChange={(v) => {
                setFormPresbytery(v.presbyteryId);
                setForm((f) => ({ ...f, parishId: v.parishId, localChurchId: f.parishId === v.parishId ? f.localChurchId : "" }));
              }}
            />
            {localChurches.length > 0 && (
              <Field label={t("localChurches.localChurch")} hint={t("localChurches.communityHint")}>
                <Select value={form.localChurchId} onChange={set("localChurchId")}>
                  <option value="">{t("localChurches.noneChosen")}</option>
                  {localChurches.map((lc) => <option key={lc.id} value={lc.id}>{lc.name}</option>)}
                </Select>
              </Field>
            )}
            <Field label={t("common.description")}>
              <Textarea value={form.description} onChange={set("description")} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t("common.location")}>
            <FieldRow cols={3}>
              <Field label={t("field.sector")}>
                <Input value={form.sector} onChange={set("sector")} />
              </Field>
              <Field label={t("field.cell")}>
                <Input value={form.cell} onChange={set("cell")} />
              </Field>
              <Field label={t("field.village")}>
                <Input value={form.village} onChange={set("village")} />
              </Field>
            </FieldRow>
            <Field label={t("form.meetingPlace")}>
              <Input value={form.location} onChange={set("location")} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t("common.leader")}>
            <PersonField
              key={`leader-${editingId ?? "new"}`}
              label={t("common.leaderSName")}
              presbyteryId={formPresbytery || undefined}
              withContacts
              value={{ id: form.leaderId, name: form.leaderName, phone: form.leaderPhone, email: form.leaderEmail }}
              onChange={(v) => setForm((f) => ({ ...f, leaderId: v.id, leaderName: v.name, leaderPhone: v.phone ?? "", leaderEmail: v.email ?? "" }))}
            />
            <PersonField
              key={`assistant-${editingId ?? "new"}`}
              label={t("communities.assistantLeaderSName")}
              presbyteryId={formPresbytery || undefined}
              value={{ id: form.assistantLeaderId, name: form.assistantLeaderName }}
              onChange={(v) => setForm((f) => ({ ...f, assistantLeaderId: v.id, assistantLeaderName: v.name }))}
            />
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("communities.deleteCommunity")}
        message={t("communities.deleteThisCommunityItsMembersWill")}
        confirmLabel={t("communities.deleteCommunity")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
