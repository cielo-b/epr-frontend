"use client";

import Link from "next/link";
import { useState } from "react";
import { Home, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  ButtonLink,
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
  Textarea,
  Th,
  Toolbar,
  Tr,
  PhoneOnly,
  SearchSelect,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { fmtDate, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { useCommunities, usePlaces } from "@/lib/usePlaces";

interface Household {
  id: string;
  code: string;
  name: string;
  parishId: string;
  communityId?: string;
  headMemberId?: string;
  phone?: string;
  sector?: string;
  cell?: string;
  village?: string;
  notes?: string;
  source?: string;
  memberCount?: number;
  parish?: { name: string };
  community?: { name: string };
  members?: { id: string; membershipNumber: string; firstName: string; lastName: string; gender: string; dateOfBirth: string; householdRole?: string; status: string; phone?: string }[];
}

const EMPTY = { name: "", parishId: "", communityId: "", phone: "", sector: "", cell: "", village: "", notes: "", headMemberId: "" };

/** Families of the parish: who lives together, with one person as head. Members stay in the member register. */
export default function HouseholdsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "", communityId: "" });
  const list = usePagedList<Household>("/households", { enabled: !!user, filters: place });
  const places = usePlaces(!!user);
  const [formPresbytery, setFormPresbytery] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<Household | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewing, setViewing] = useState<Household | null>(null);
  const [toDelete, setToDelete] = useState<Household | null>(null);
  const [deleting, setDeleting] = useState(false);
  const editCommunities = useCommunities(editing ? form.parishId : undefined);

  const can = (a: string) => authService.can("MEMBERS", a);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    const only = places.parishes.length === 1 ? places.parishes[0].id : "";
    setEditing(null);
    setForm({ ...EMPTY, parishId: place.parishId || only, communityId: place.communityId });
    setFormPresbytery(place.presbyteryId || places.presbyteryOf(place.parishId || only));
    setFormOpen(true);
  };

  const openEdit = async (h: Household) => {
    try {
      const { data } = await api.get<Household>(`/households/${h.id}`);
      setEditing(data);
      setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, (data as any)[k] ?? ""])) as typeof EMPTY);
      setFormPresbytery(places.presbyteryOf(data.parishId));
      setFormOpen(true);
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  const view = async (h: Household) => {
    try {
      setViewing((await api.get<Household>(`/households/${h.id}`)).data);
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const body = { ...clean(form, ["parishId", "headMemberId"]), communityId: form.communityId || null, headMemberId: form.headMemberId || undefined };
        await api.patch(`/households/${editing.id}`, body);
      } else {
        await api.post("/households", clean(form, ["headMemberId"]));
      }
      addToast(editing ? t("households.saved") : t("households.added"), "success");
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
      await api.delete(`/households/${toDelete.id}`);
      addToast(t("households.removed"), "success");
      setToDelete(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;
  const filtered = !!(list.query || place.presbyteryId || place.parishId || place.communityId);

  return (
    <AppShell
      title={t("households.title")}
      subtitle={t("households.subtitle")}
      actions={
        can("CREATE") && (
          <>
            <ButtonLink href="/phone" variant="secondary">{t("households.withPeople")}</ButtonLink>
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("households.add")}</Button>
          </>
        )
      }
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("households.search")} className="md:w-80" />
          <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ ...v, communityId: v.communityId ?? "" })} community />
        </Toolbar>
        <Table phoneHide={[1, 2, 3]} label={t("households.title")}>
          <THead>
            <Th>{t("households.household")}</Th>
            <Th>{t("members.parishCommunity")}</Th>
            <Th>{t("common.location")}</Th>
            <Th align="right">{t("households.people")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={5} loading />
            ) : !list.items.length ? (
              <TableState
                colSpan={5}
                empty={
                  filtered ? (
                    t("common.noResults")
                  ) : (
                    <EmptyState
                      icon={<Home />}
                      title={t("households.none")}
                      description={t("households.noneNote")}
                      action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("households.add")}</Button>}
                    />
                  )
                }
              />
            ) : (
              list.items.map((h) => (
                <Tr key={h.id}>
                  <Td>
                    <button type="button" className="text-left font-medium hover:underline" onClick={() => view(h)}>{h.name}</button>
                    <div className="text-sm text-ink-3">{h.code}</div>
                    <PhoneOnly>{fmtNum(h.memberCount ?? 0)} {t("households.people").toLowerCase()}</PhoneOnly>
                  </Td>
                  <Td>
                    <div>{h.parish?.name ?? "—"}</div>
                    <div className="text-sm text-ink-2">{h.community?.name ?? t("members.noCommunity")}</div>
                  </Td>
                  <Td className="text-ink-2">{[h.village, h.cell, h.sector].filter(Boolean).join(", ") || "—"}</Td>
                  <Td align="right">{fmtNum(h.memberCount ?? 0)}</Td>
                  <Td>
                    <RowActions
                      onEdit={can("UPDATE") ? () => openEdit(h) : undefined}
                      onDelete={can("DELETE") ? () => setToDelete(h) : undefined}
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
        title={editing ? t("households.edit") : t("households.add")}
        description={editing ? editing.code : t("households.codeAuto")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{editing ? t("common.saveChanges") : t("households.add")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("households.household")}>
            <Field label={t("phone.householdName")} hint={t("phone.householdNameHint")} required>
              <Input value={form.name} onChange={set("name")} required />
            </Field>
            {editing ? (
              <Field label={t("common.community")}>
                <SearchSelect value={form.communityId} onChange={(communityId) => setForm((f) => ({ ...f, communityId }))} options={editCommunities} emptyLabel={t("phone.noCommunity")} />
              </Field>
            ) : (
              <PlaceFields
                places={places}
                presbyteryId={formPresbytery}
                parishId={form.parishId}
                communityId={form.communityId}
                community
                onChange={(v) => {
                  setFormPresbytery(v.presbyteryId);
                  setForm((f) => ({ ...f, parishId: v.parishId, communityId: v.communityId ?? "" }));
                }}
              />
            )}
            {editing && (editing.members?.length ?? 0) > 0 && (
              <Field label={t("households.head")}>
                <Select value={form.headMemberId} onChange={set("headMemberId")}>
                  <option value="">{t("rules.choose")}</option>
                  {editing.members!.map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}
                </Select>
              </Field>
            )}
          </FieldGroup>
          <FieldGroup title={t("common.location")}>
            <Field label={t("field.phone")}><Input type="tel" value={form.phone} onChange={set("phone")} /></Field>
            <FieldRow cols={3}>
              <Field label={t("field.sector")}><Input value={form.sector} onChange={set("sector")} /></Field>
              <Field label={t("field.cell")}><Input value={form.cell} onChange={set("cell")} /></Field>
              <Field label={t("field.village")}><Input value={form.village} onChange={set("village")} /></Field>
            </FieldRow>
            <Field label={t("households.notes")}><Textarea value={form.notes} onChange={set("notes")} /></Field>
          </FieldGroup>
          {!editing && <p className="text-sm text-ink-2">{t("households.addPeopleLater")}</p>}
        </div>
      </Modal>

      <Modal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.name ?? ""}
        description={viewing ? `${viewing.code}, ${viewing.parish?.name ?? ""}${viewing.community ? `, ${viewing.community.name}` : ""}` : undefined}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setViewing(null)}>{t("common.close")}</Button>}
      >
        {viewing && (
          viewing.members?.length ? (
            <Table label={t("households.people")}>
              <THead>
                <Th>{t("members.member")}</Th>
                <Th>{t("phone.role")}</Th>
                <Th>{t("entry.dateOfBirth")}</Th>
                <Th>{t("common.status")}</Th>
              </THead>
              <TBody>
                {viewing.members.map((m) => (
                  <Tr key={m.id}>
                    <Td>
                      <Link href={`/members?edit=${m.id}`} className="font-medium hover:underline">{m.firstName} {m.lastName}</Link>
                      <div className="text-sm text-ink-3">{m.membershipNumber}</div>
                    </Td>
                    <Td>{m.householdRole ? tEnum("householdRole", m.householdRole) : "—"}{m.id === viewing.headMemberId && m.householdRole !== "head" ? ` (${t("households.head")})` : ""}</Td>
                    <Td>{fmtDate(m.dateOfBirth)}</Td>
                    <Td><Badge>{tEnum("memberStatus", m.status)}</Badge></Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ) : (
            <p className="text-ink-2">{t("households.empty")}</p>
          )
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("households.remove")}
        message={t("households.removeNote")}
        confirmLabel={t("households.remove")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
