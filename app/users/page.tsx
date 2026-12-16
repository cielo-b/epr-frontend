"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Power, UserCog } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RowActions } from "@/components/DataTransfer";
import { PlaceFields } from "@/components/PlaceFields";
import PermissionManager from "@/components/PermissionManager";
import { useToast } from "@/components/ToastProvider";
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FieldRow,
  IconButton,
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
  Tabs,
  Td,
  Th,
  Toolbar,
  Tr, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { fmtDate, t, tEnum } from "@/lib/i18n";
import { LANGS } from "@/lib/i18n/core";
import { UserRole, outranks } from "@/lib/roles";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface Account {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  role: string;
  isActive: boolean;
  customRoleId?: string;
  customRole?: { name: string };
  presbyteryId?: string;
  parishId?: string;
  communityId?: string;
  preferredLanguage?: string;
  createdAt: string;
}

type Level = "synod" | "presbytery" | "parish" | "community";

/** The part of the church a role belongs to. */
const levelOf = (role: string): Level => {
  if (role === "SUPERADMIN" || role.startsWith("CHURCH_")) return "synod";
  if (role.startsWith("PRESBYTERY_")) return "presbytery";
  if (role.startsWith("PARISH_") || ["REVEREND", "DEACON", "EVANGELIST", "ELDER"].includes(role)) return "parish";
  return "community";
};

const EMPTY = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  role: UserRole.MEMBER as string,
  isActive: true,
  password: "",
  customRoleId: "",
  presbyteryId: "",
  parishId: "",
  communityId: "",
  preferredLanguage: "",
};

export default function UsersPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const places = usePlaces(!!user);
  const list = usePagedList<Account>("/users", { enabled: !!user });
  const [customRoles, setCustomRoles] = useState<{ id: string; name: string }[]>([]);
  const isAdmin = user?.role === UserRole.SUPERADMIN;

  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<Account | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [tab, setTab] = useState<"account" | "permissions">("account");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: "toggle" | "delete"; user: Account } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Custom roles are only for the system administrator.
    if (isAdmin) api.get("/roles").then((r) => setCustomRoles(r.data)).catch(() => undefined);
  }, [isAdmin]);

  // Only roles below the signed-in person's own position (the API refuses the others).
  const roleOptions = useMemo(
    () =>
      Object.values(UserRole)
        .filter((r) => outranks(user?.role, r) || (editing && r === editing.role))
        .map((r) => ({ value: r, label: tEnum("role", r) })),
    [user?.role, editing],
  );

  const can = (action: string) => authService.can("USERS", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setTab("account");
    setFormOpen(true);
  };

  const openEdit = (u: Account) => {
    setEditing(u);
    setForm({
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      phone: u.phone ?? "",
      role: u.role,
      isActive: u.isActive,
      password: "",
      customRoleId: u.customRoleId ?? "",
      presbyteryId: u.presbyteryId ?? places.presbyteryOf(u.parishId),
      parishId: u.parishId ?? "",
      communityId: u.communityId ?? "",
      preferredLanguage: u.preferredLanguage ?? "",
    });
    setTab("account");
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const level = levelOf(form.role);
      const payload: Record<string, unknown> = clean({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: form.phone,
        role: form.role,
        isActive: form.isActive,
        // Each role belongs to one unit of the church: send only the unit its level needs.
        presbyteryId: level === "presbytery" ? form.presbyteryId : undefined,
        parishId: level === "parish" ? form.parishId : undefined,
        communityId: level === "community" ? form.communityId : undefined,
        preferredLanguage: form.preferredLanguage,
        password: editing ? undefined : form.password,
      });
      if (isAdmin) payload.customRoleId = form.customRoleId || undefined;
      if (editing) await api.patch(`/users/${editing.id}`, payload);
      else await api.post("/users", payload);
      addToast(editing ? t("users.accountSaved") : t("users.accountCreated"), "success");
      setFormOpen(false);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    const u = confirm.user;
    try {
      if (confirm.kind === "toggle") {
        await api.patch(`/users/${u.id}`, { isActive: !u.isActive });
        addToast(u.isActive ? t("users.accountDeactivated") : t("users.accountActivated"), "success");
      } else {
        await api.delete(`/users/${u.id}`);
        addToast(t("users.accountDeleted"), "success");
      }
      setConfirm(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  const placeName = (u: Account) => {
    const level = levelOf(u.role);
    if (level === "synod") return t("users.wholeChurch");
    if (level === "presbytery") return places.presbyteries.find((p) => p.id === u.presbyteryId)?.name ?? "—";
    return places.parishes.find((p) => p.id === u.parishId)?.name ?? "—";
  };
  const level = levelOf(form.role);

  return (
    <AppShell
      title={t("common.users2")}
      subtitle={t("users.whoCanUseTheSystemAnd")}
      actions={
        can("CREATE") && (
          <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
            {t("users.newAccount")}
          </Button>
        )
      }
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchUsers")} className="md:w-80" />
        </Toolbar>
        <Table phoneHide={[2, 3, 4, 5]} label={t("common.users2")}>
          <THead>
            <Th>{t("users.name")}</Th>
            <Th>{t("users.role")}</Th>
            <Th>{t("users.placeCol")}</Th>
            <Th>{t("users.createdCol")}</Th>
            <Th>{t("common.status")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={6} loading />
            ) : !list.items.length ? (
              <TableState
                colSpan={6}
                empty={list.query ? t("common.noResults") : <EmptyState icon={<UserCog />} title={t("users.noAccountsFound")} />}
              />
            ) : (
              list.items.map((u) => {
                const name = `${u.firstName} ${u.lastName}`;
                return (
                  <Tr key={u.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={name} size="sm" />
                        <div>
                          <div className="font-medium">{name}</div>
                          <div className="text-sm text-ink-2">{u.email}</div>
                          <PhoneOnly>{tEnum("role", u.role)}</PhoneOnly>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div>{tEnum("role", u.role)}</div>
                      {u.customRole && <div className="text-sm text-ink-2">{u.customRole.name}</div>}
                    </Td>
                    <Td className="text-ink-2">{placeName(u)}</Td>
                    <Td className="text-ink-2">{fmtDate(u.createdAt)}</Td>
                    <Td>
                      <Badge tone={u.isActive ? "ok" : "neutral"}>{u.isActive ? t("common.active") : t("common.inactive")}</Badge>
                    </Td>
                    <Td>
                      <RowActions
                        onEdit={can("UPDATE") && (outranks(user.role, u.role) || (isAdmin && u.id === user.id)) ? () => openEdit(u) : undefined}
                        onDelete={can("DELETE") && u.id !== user.id && outranks(user.role, u.role) ? () => setConfirm({ kind: "delete", user: u }) : undefined}
                      >
                        {can("UPDATE") && u.id !== user.id && outranks(user.role, u.role) && (
                          <IconButton
                            label={u.isActive ? t("common.deactivate") : t("users.activate")}
                            size="sm"
                            onClick={() => setConfirm({ kind: "toggle", user: u })}
                          >
                            <Power className="h-4 w-4" />
                          </IconButton>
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `${editing.firstName} ${editing.lastName}` : t("users.newAccount")}
        description={editing?.createdAt ? t("users.createdOn", { 0: fmtDate(editing.createdAt) }) : undefined}
        size="lg"
        onSubmit={tab === "account" ? save : undefined}
        footer={
          tab === "account" ? (
            <>
              <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
              <Button type="submit" loading={saving}>{editing ? t("common.saveChanges2") : t("users.newAccount")}</Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.close")}</Button>
          )
        }
      >
        {editing && isAdmin && (
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: "account", label: t("users.account") },
              { value: "permissions", label: t("users.extraPermissions") },
            ]}
            className="mb-5"
          />
        )}
        {tab === "permissions" && editing ? (
          <PermissionManager userId={editing.id} userName={`${editing.firstName} ${editing.lastName}`} />
        ) : (
          <div className="flex flex-col gap-4">
            <FieldRow>
              <Field label={t("common.firstName2")} required>
                <Input value={form.firstName} onChange={set("firstName")} required />
              </Field>
              <Field label={t("common.lastName2")} required>
                <Input value={form.lastName} onChange={set("lastName")} required />
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("common.email")} required>
                <Input type="email" value={form.email} onChange={set("email")} required autoComplete="off" />
              </Field>
              <Field label={t("field.phone")} hint={t("people.phoneHint")}>
                <Input type="tel" value={form.phone} onChange={set("phone")} placeholder="+250 7…" />
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("users.languageForEmails")}>
                <Select value={form.preferredLanguage} onChange={set("preferredLanguage")}>
                  <option value="">{t("common.systemDefault")}</option>
                  {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </Select>
              </Field>
              <div />
            </FieldRow>
            <Field label={t("users.role")} required>
              <SearchSelect value={form.role} onChange={(role) => setForm((f) => ({ ...f, role }))} options={roleOptions} />
            </Field>
            {level === "presbytery" && (
              <Field label={t("common.presbytery")} required>
                <SearchSelect
                  value={form.presbyteryId}
                  onChange={(presbyteryId) => setForm((f) => ({ ...f, presbyteryId }))}
                  options={places.presbyteryOptions}
                  placeholder={t("users.choose")}
                />
              </Field>
            )}
            {(level === "parish" || level === "community") && (
              <PlaceFields
                places={places}
                presbyteryId={form.presbyteryId}
                parishId={form.parishId}
                communityId={form.communityId}
                community={level === "community"}
                onChange={(v) => setForm((f) => ({ ...f, presbyteryId: v.presbyteryId, parishId: v.parishId, communityId: v.communityId ?? "" }))}
              />
            )}
            {isAdmin && customRoles.length > 0 && (
              <Field label={t("users.customRole")} hint={t("users.aCustomRoleReplacesTheStandard")}>
                <Select value={form.customRoleId} onChange={set("customRoleId")}>
                  <option value="">{t("users.noneStandardPermissions")}</option>
                  {customRoles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </Select>
              </Field>
            )}
            {!editing && (
              <Field label={t("users.passwordOptional")} hint={t("users.withoutAPasswordThePersonReceives")}>
                <Input type="password" value={form.password} onChange={set("password")} autoComplete="new-password" minLength={8} />
              </Field>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        title={
          confirm?.kind === "delete"
            ? t("users.deleteAccount")
            : confirm?.user.isActive
              ? t("common.deactivate")
              : t("users.activate")
        }
        message={
          confirm
            ? t(
                confirm.kind === "delete"
                  ? "users.deleteTheAccountOfThisCannot"
                  : confirm.user.isActive
                    ? "users.deactivateTheAccountOf"
                    : "users.activateTheAccountOf",
                { 0: confirm.user.firstName, 1: confirm.user.lastName },
              )
            : ""
        }
        confirmLabel={confirm?.kind === "delete" ? t("common.delete") : confirm?.user.isActive ? t("common.deactivate") : t("users.activate")}
        tone={confirm?.kind === "toggle" && !confirm.user.isActive ? "primary" : "danger"}
        loading={busy}
        onConfirm={runConfirm}
        onCancel={() => setConfirm(null)}
      />
    </AppShell>
  );
}
