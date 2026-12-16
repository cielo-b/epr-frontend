"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Map as MapIcon, Plus } from "lucide-react";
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
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Th,
  Toolbar,
  Tr,
  Textarea,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { fmtNum, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useEditParam } from "@/lib/useEditParam";
import { usePagedList } from "@/lib/usePagedList";

interface Presbytery {
  id: string;
  name: string;
  description?: string;
  location?: string;
  region?: string;
  leaderId?: string | null;
  leaderName?: string;
  leaderPhone?: string;
  leaderEmail?: string;
  officeAddress?: string;
  officePhone?: string;
  officeEmail?: string;
  totalParishes: number;
  totalCommunities: number;
  totalMembers: number;
}

const EMPTY = {
  name: "",
  description: "",
  location: "",
  region: "",
  leaderId: "",
  leaderName: "",
  leaderPhone: "",
  leaderEmail: "",
  officeAddress: "",
  officePhone: "",
  officeEmail: "",
};

export default function PresbyteriesPage() {
  const router = useRouter();
  const user = useCurrentUser();
  const { addToast } = useToast();
  const list = usePagedList<Presbytery>("/presbyteries", { enabled: !!user });

  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Presbytery | null>(null);
  const [deleting, setDeleting] = useState(false);

  const can = (action: string) => authService.can("PRESBYTERIES", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY);
    setFormOpen(true);
  };

  const openEdit = (p: Presbytery) => {
    setEditingId(p.id);
    setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, (p as any)[k] ?? ""])) as typeof EMPTY);
    setFormOpen(true);
  };

  useEditParam<Presbytery>("/presbyteries", !!user, openEdit);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.patch(`/presbyteries/${editingId}`, { ...clean(form), leaderId: form.leaderId || null });
        addToast(t("presbyteries.presbyteryUpdated", { 0: form.name }), "success");
      } else {
        await api.post("/presbyteries", clean(form));
        addToast(t("presbyteries.presbyteryAdded", { 0: form.name }), "success");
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
      await api.delete(`/presbyteries/${toDelete.id}`);
      addToast(t("presbyteries.presbyteryDeleted"), "success");
      setToDelete(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err, t("presbyteries.thePresbyteryCouldNotBeDeleted")), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;

  return (
    <AppShell
      title={t("presbyteries.presbyteries")}
      subtitle={t("presbyteries.theRegionalBodiesOfTheChurch")}
      actions={
        <>
          <DataTransfer module="presbyteries" onImported={list.reload} canImport={can("UPLOAD")} canExport={can("DOWNLOAD")} />
          {can("CREATE") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {t("presbyteries.addAPresbytery")}
            </Button>
          )}
        </>
      }
    >
      <Panel flush>
        <Toolbar>
          <SearchInput
            value={list.query}
            onChange={list.setQuery}
            placeholder={t("list.searchPresbyteries")}
            className="md:w-80"
          />
        </Toolbar>
        <Table phoneHide={[2, 3, 4, 5]} label={t("presbyteries.presbyteries")}>
          <THead>
            <Th>{t("presbyteries.presbyteryName")}</Th>
            <Th>{t("common.location")}</Th>
            <Th>{t("common.leader")}</Th>
            <Th align="right">{t("common.parishes")}</Th>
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
                  list.query ? (
                    t("common.noResults")
                  ) : (
                    <EmptyState
                      icon={<MapIcon />}
                      title={t("list.noPresbyteries")}
                      action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("presbyteries.addAPresbytery")}</Button>}
                    />
                  )
                }
              />
            ) : (
              list.items.map((p) => (
                <Tr key={p.id} onClick={() => router.push(`/presbyteries/${p.id}`)}>
                  <Td className="font-medium">{p.name}</Td>
                  <Td className="text-ink-2">{[p.location, p.region].filter(Boolean).join(", ") || "—"}</Td>
                  <Td>
                    {p.leaderName ? (
                      <>
                        <div>{p.leaderName}</div>
                        {p.leaderPhone && <div className="text-sm text-ink-2">{p.leaderPhone}</div>}
                      </>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td align="right">{fmtNum(p.totalParishes)}</Td>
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
        title={editingId ? t("presbyteries.editPresbytery") : t("presbyteries.newPresbytery")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>
              {editingId ? t("presbyteries.save") : t("presbyteries.addPresbytery")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("form.identity")}>
            <Field label={t("presbyteries.presbyteryName2")} required>
              <Input value={form.name} onChange={set("name")} placeholder={t("presbyteries.eGGitarama")} required />
            </Field>
            <FieldRow>
              <Field label={t("common.location")}>
                <Input value={form.location} onChange={set("location")} placeholder={t("presbyteries.town")} />
              </Field>
              <Field label={t("presbyteries.region")}>
                <Input value={form.region} onChange={set("region")} />
              </Field>
            </FieldRow>
            <Field label={t("common.description")}>
              <Textarea value={form.description} onChange={set("description")} placeholder={t("presbyteries.aFewWordsAboutThePresbytery")} />
            </Field>
          </FieldGroup>
          <FieldGroup title={t("common.leader")}>
            <PersonField
              key={editingId ?? "new"}
              label={t("common.leaderSName")}
              presbyteryId={editingId ?? undefined}
              disabledHint={editingId ? undefined : t("people.afterSaving")}
              withContacts
              placeholder={t("presbyteries.eGRevJeanMugabo")}
              value={{ id: form.leaderId, name: form.leaderName, phone: form.leaderPhone, email: form.leaderEmail }}
              onChange={(v) => setForm((f) => ({ ...f, leaderId: v.id, leaderName: v.name, leaderPhone: v.phone ?? "", leaderEmail: v.email ?? "" }))}
            />
          </FieldGroup>
          <FieldGroup title={t("form.office")}>
            <Field label={t("common.officeAddress")}>
              <Input value={form.officeAddress} onChange={set("officeAddress")} placeholder={t("presbyteries.officeLocation")} />
            </Field>
            <FieldRow>
              <Field label={t("common.officePhone")}>
                <Input type="tel" value={form.officePhone} onChange={set("officePhone")} placeholder="+250 7…" />
              </Field>
              <Field label={t("common.officeEmail")}>
                <Input type="email" value={form.officeEmail} onChange={set("officeEmail")} />
              </Field>
            </FieldRow>
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("presbyteries.deletePresbytery")}
        message={t("presbyteries.deleteThisPresbyteryItAffectsEvery")}
        confirmLabel={t("presbyteries.deletePresbytery")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
