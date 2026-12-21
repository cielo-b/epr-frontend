"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RowActions } from "@/components/DataTransfer";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  ButtonLink,
  ConfirmDialog,
  DetailList,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  Input,
  Loading,
  Modal,
  Notice,
  Panel,
  RecordPicker,
  SearchSelect,
  Select,
  TBody,
  THead,
  Table,
  TableState,
  Tabs,
  Td,
  Textarea,
  Th,
  Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtNum, getLang, t, tEnum } from "@/lib/i18n";
import { monthName } from "@/lib/i18n/core";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePlaces } from "@/lib/usePlaces";

type Level = "SYNOD" | "PRESBYTERY" | "PARISH" | "COMMUNITY";
type Grant = { resource: string; actions: string[] };

interface Role {
  id: string;
  name: string;
  description?: string;
  level: Level;
  targetId?: string | null;
  permissions: Grant[];
}

interface Health {
  status: string;
  database: string;
  uptime: number;
  latencyMs: number;
}

const AREAS = ["MEMBERS", "COMMUNITIES", "PARISHES", "PRESBYTERIES", "CLERGY", "SACRAMENTS", "EVENTS", "CONTRIBUTIONS", "EXPENSES"];
const ACTIONS = ["VIEW", "CREATE", "UPDATE", "DELETE"];
const EMPTY_ROLE = { name: "", description: "", level: "SYNOD" as Level, targetId: "", permissions: [] as Grant[] };

export default function SettingsPage() {
  const user = useCurrentUser();
  const router = useRouter();
  const { addToast } = useToast();
  const isAdmin = user?.role === "SUPERADMIN";
  const allowed = !!user && authService.can("SETTINGS", "UPDATE");
  const places = usePlaces(isAdmin);

  const [tab, setTab] = useState<"church" | "finance" | "roles" | "status">("church");
  const [loaded, setLoaded] = useState(false);
  const [church, setChurch] = useState({ CHURCH_NAME: "", CHURCH_ADDRESS: "", CHURCH_EMAIL: "", CHURCH_PHONE: "" });
  const [finance, setFinance] = useState({ CURRENCY: "RWF", FINANCIAL_YEAR_START: "1" });
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [roles, setRoles] = useState<Role[] | null>(null);
  const [roleForm, setRoleForm] = useState(EMPTY_ROLE);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleOpen, setRoleOpen] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState<Role | null>(null);
  const [targetLabel, setTargetLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);

  const loadSettings = () =>
    api.get("/settings").then((r) => {
      const values: Record<string, string> = {};
      for (const s of r.data as { key: string; value: string }[]) values[s.key] = s.value;
      setChurch((c) => ({ ...c, ...pick(values, c) }));
      setFinance((f) => ({ ...f, ...pick(values, f) }));
      setLoaded(true);
    });
  const loadRoles = () => api.get("/roles").then((r) => setRoles(r.data)).catch(() => setRoles([]));

  useEffect(() => {
    if (!user) return;
    if (!allowed) {
      router.replace("/epr-dashboard");
      return;
    }
    loadSettings().catch((err) => addToast(apiError(err), "error"));
    // Custom roles and system status are for the system administrator only.
    if (isAdmin) {
      loadRoles();
      const started = performance.now();
      api.get("/admin/system-health").then((r) => setHealth({ ...r.data, latencyMs: Math.round(performance.now() - started) })).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, allowed, isAdmin]);

  const save = async () => {
    setSaving(true);
    try {
      await api.post("/settings", { ...church, ...finance });
      addToast(t("settings.settingsSaved"), "success");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      await api.post("/settings/initialize");
      await loadSettings();
      setConfirmReset(false);
      addToast(t("settings.settingsRestoredToTheirDefaultValues"), "success");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const openRole = (r: Role | null) => {
    setEditingRole(r);
    setRoleForm(r ? { name: r.name, description: r.description ?? "", level: r.level, targetId: r.targetId ?? "", permissions: r.permissions ?? [] } : EMPTY_ROLE);
    setTargetLabel(r?.targetId ? unitName(r) : "");
    setRoleOpen(true);
  };

  const saveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { ...roleForm, targetId: roleForm.level === "SYNOD" ? null : roleForm.targetId || null };
      if (editingRole) await api.patch(`/roles/${editingRole.id}`, payload);
      else await api.post("/roles", payload);
      addToast(editingRole ? t("settings.roleSaved") : t("settings.newRoleCreated"), "success");
      setRoleOpen(false);
      loadRoles();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const deleteRole = async () => {
    if (!roleToDelete) return;
    setBusy(true);
    try {
      await api.delete(`/roles/${roleToDelete.id}`);
      addToast(t("settings.roleDeleted"), "success");
      setRoleToDelete(null);
      loadRoles();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const has = (resource: string, action: string) => !!roleForm.permissions.find((p) => p.resource === resource)?.actions.includes(action);
  const toggle = (resource: string, action: string) =>
    setRoleForm((f) => {
      const others = f.permissions.filter((p) => p.resource !== resource);
      const current = f.permissions.find((p) => p.resource === resource)?.actions ?? [];
      const actions = current.includes(action) ? current.filter((a) => a !== action) : [...current, action];
      return { ...f, permissions: actions.length ? [...others, { resource, actions }] : others };
    });

  const unitName = (r: { level: Level; targetId?: string | null }) => {
    if (!r.targetId) return "";
    if (r.level === "PRESBYTERY") return places.presbyteries.find((p) => p.id === r.targetId)?.name ?? "";
    if (r.level === "PARISH") return places.parishes.find((p) => p.id === r.targetId)?.name ?? "";
    return "";
  };

  if (!user || !allowed) return null;

  const tabs = [
    { value: "church" as const, label: t("settings.churchDetails2") },
    { value: "finance" as const, label: t("settings.finance2") },
    ...(isAdmin
      ? [
          { value: "roles" as const, label: t("settings.customRoles"), count: roles?.length },
          { value: "status" as const, label: t("settings.systemStatusTitle") },
        ]
      : []),
  ];
  const editsSettings = tab === "church" || tab === "finance";

  return (
    <AppShell
      title={t("common.systemSettings")}
      subtitle={t("settings.settingsThatApplyToTheWhole")}
      actions={
        editsSettings ? (
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(true)}>{t("settings.restoreDefaults")}</Button>
            <Button onClick={save} loading={saving} disabled={!loaded}>{t("common.saveChanges")}</Button>
          </>
        ) : tab === "roles" ? (
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => openRole(null)}>{t("settings.newRole")}</Button>
        ) : undefined
      }
    >
      <div className="flex max-w-5xl flex-col gap-6">
        <Tabs value={tab} onChange={setTab} items={tabs} />
        <p className="text-ink-2">
          {t("rules.settingsPointer")}{" "}
          <ButtonLink href="/settings/rules" variant="ghost" size="sm">{t("rules.title")}</ButtonLink>
        </p>

        {!loaded ? (
          <Loading />
        ) : tab === "church" ? (
          <Panel title={t("settings.churchDetails2")} description={t("settings.officialNameAndContactDetails")}>
            <div className="flex flex-col gap-4">
              <Field label={t("settings.officialName")}>
                <Input value={church.CHURCH_NAME} onChange={(e) => setChurch((c) => ({ ...c, CHURCH_NAME: e.target.value }))} />
              </Field>
              <FieldRow>
                <Field label={t("settings.publicEmail")}>
                  <Input type="email" value={church.CHURCH_EMAIL} onChange={(e) => setChurch((c) => ({ ...c, CHURCH_EMAIL: e.target.value }))} />
                </Field>
                <Field label={t("settings.phoneNumber")}>
                  <Input type="tel" value={church.CHURCH_PHONE} onChange={(e) => setChurch((c) => ({ ...c, CHURCH_PHONE: e.target.value }))} />
                </Field>
              </FieldRow>
              <Field label={t("settings.headOfficeAddress")}>
                <Textarea value={church.CHURCH_ADDRESS} onChange={(e) => setChurch((c) => ({ ...c, CHURCH_ADDRESS: e.target.value }))} />
              </Field>
            </div>
          </Panel>
        ) : tab === "finance" ? (
          <Panel title={t("settings.finance2")} description={t("settings.currencyAndFinancialYear")}>
            <div className="flex flex-col gap-4">
              <Notice tone="info">{t("settings.changesHereApplyToTheWhole")}</Notice>
              <FieldRow>
                <Field label={t("settings.mainCurrency")} hint={t("settings.allAccountsAreKeptInThis")}>
                  <Select value={finance.CURRENCY} onChange={(e) => setFinance((f) => ({ ...f, CURRENCY: e.target.value }))}>
                    <option value="RWF">{t("settings.rwandanFrancRwf")}</option>
                    <option value="USD">{t("settings.usDollarUsd")}</option>
                    <option value="EUR">{t("settings.euroEur")}</option>
                  </Select>
                </Field>
                <Field label={t("settings.firstMonthOfTheFinancialYear")}>
                  <Select value={finance.FINANCIAL_YEAR_START} onChange={(e) => setFinance((f) => ({ ...f, FINANCIAL_YEAR_START: e.target.value }))}>
                    {Array.from({ length: 12 }, (_, i) => (
                      <option key={i} value={String(i + 1)}>{monthName(i, getLang())}</option>
                    ))}
                  </Select>
                </Field>
              </FieldRow>
            </div>
          </Panel>
        ) : tab === "roles" ? (
          <Panel flush title={t("settings.customRoles")} description={t("settings.rolesWithTheirOwnPermissionsOn")}>
            <Table phoneHide={[2, 3, 4]} label={t("settings.customRoles")}>
              <THead>
                <Th>{t("settings.roleName")}</Th>
                <Th>{t("settings.level")}</Th>
                <Th>{t("settings.whichUnit")}</Th>
                <Th align="right">{t("settings.permissions")}</Th>
                <Th><span className="sr-only">{t("common.actions")}</span></Th>
              </THead>
              <TBody>
                {roles === null ? (
                  <TableState colSpan={5} loading />
                ) : !roles.length ? (
                  <TableState
                    colSpan={5}
                    empty={
                      <EmptyState
                        icon={<ShieldCheck />}
                        title={t("settings.noRolesYet")}
                        action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => openRole(null)}>{t("settings.newRole")}</Button>}
                      />
                    }
                  />
                ) : (
                  roles.map((r) => (
                    <Tr key={r.id}>
                      <Td>
                        <div className="font-medium">{r.name}</div>
                        <div className="text-sm text-ink-2">{r.description || t("settings.noDescription")}</div>
                      </Td>
                      <Td>{tEnum("roleLevel", r.level)}</Td>
                      <Td className="text-ink-2">{r.level === "SYNOD" ? "—" : unitName(r) || t("settings.limitedAccess")}</Td>
                      <Td align="right">{fmtNum((r.permissions ?? []).reduce((n, p) => n + p.actions.length, 0))}</Td>
                      <Td>
                        <RowActions onEdit={() => openRole(r)} onDelete={() => setRoleToDelete(r)} />
                      </Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
          </Panel>
        ) : (
          <Panel
            title={t("settings.systemStatusTitle")}
            actions={<ButtonLink href="/admin/audit-logs" size="sm">{t("settings.openTheActivityLog")}</ButtonLink>}
          >
            {health ? (
              <DetailList
                items={[
                  { label: t("common.status"), value: <Badge tone={health.status === "healthy" ? "ok" : "bad"}>{tEnum("healthStatus", health.status)}</Badge> },
                  { label: t("settings.database2"), value: t(health.database === "connected" ? "common.dbConnected" : "common.dbDisconnected") },
                  { label: t("settings.runningFor2"), value: t("common.hours", { n: fmtNum(Math.floor(health.uptime / 3600)) }) },
                  { label: t("settings.responseTime2"), value: t("common.ms", { n: health.latencyMs }) },
                ]}
              />
            ) : (
              <Loading />
            )}
          </Panel>
        )}
      </div>

      <Modal
        open={roleOpen}
        onClose={() => setRoleOpen(false)}
        title={editingRole ? t("settings.editRole") : t("settings.newRole2")}
        description={t("settings.chooseWhatThisRoleMayDo")}
        size="lg"
        onSubmit={saveRole}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRoleOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={busy}>{editingRole ? t("settings.saveRole") : t("settings.createRole")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("settings.whoTheRoleIsFor")}>
            <FieldRow>
              <Field label={t("settings.roleName")} required>
                <Input value={roleForm.name} onChange={(e) => setRoleForm((f) => ({ ...f, name: e.target.value }))} placeholder={t("settings.eGAssistantPresbyteryAccountant")} required />
              </Field>
              <Field label={t("settings.level")} required>
                <Select
                  value={roleForm.level}
                  onChange={(e) => {
                    setRoleForm((f) => ({ ...f, level: e.target.value as Level, targetId: "" }));
                    setTargetLabel("");
                  }}
                >
                  {enumOptions("roleLevel").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            </FieldRow>
            {roleForm.level === "PRESBYTERY" && (
              <Field label={t("settings.whichUnit")} required>
                <SearchSelect value={roleForm.targetId} onChange={(targetId) => setRoleForm((f) => ({ ...f, targetId }))} options={places.presbyteryOptions} placeholder={t("settings.choose")} required />
              </Field>
            )}
            {roleForm.level === "PARISH" && (
              <Field label={t("settings.whichUnit")} required>
                <SearchSelect value={roleForm.targetId} onChange={(targetId) => setRoleForm((f) => ({ ...f, targetId }))} options={places.parishOptions()} placeholder={t("settings.choose")} required />
              </Field>
            )}
            {roleForm.level === "COMMUNITY" && (
              <Field label={t("settings.whichUnit")} required>
                <RecordPicker<{ id: string; name: string; parish?: { name: string } }>
                  path="/communities"
                  value={roleForm.targetId}
                  selectedLabel={targetLabel}
                  label={(c) => c.name}
                  detail={(c) => c.parish?.name}
                  onChange={(targetId, row) => {
                    setRoleForm((f) => ({ ...f, targetId }));
                    setTargetLabel(row?.name ?? "");
                  }}
                  placeholder={t("picker.typeToSearch")}
                />
              </Field>
            )}
            <Field label={t("common.description")}>
              <Input value={roleForm.description} onChange={(e) => setRoleForm((f) => ({ ...f, description: e.target.value }))} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t("settings.permissions")}>
            <div className="overflow-hidden rounded-panel border border-line">
              <Table label={t("settings.permissions")}>
                <THead>
                  <Th>{t("common.area")}</Th>
                  {ACTIONS.map((a) => (
                    <Th key={a} align="center">{tEnum("permissionAction", a)}</Th>
                  ))}
                </THead>
                <TBody>
                  {AREAS.map((area) => (
                    <Tr key={area}>
                      <Td>{tEnum("permissionResource", area)}</Td>
                      {ACTIONS.map((a) => (
                        <Td key={a} align="center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-brand"
                            checked={has(area, a)}
                            onChange={() => toggle(area, a)}
                            aria-label={`${tEnum("permissionResource", area)}: ${tEnum("permissionAction", a)}`}
                          />
                        </Td>
                      ))}
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmReset}
        title={t("settings.restoreDefaultSettings")}
        message={t("settings.restoreTheDefaultSettingsEveryChurch")}
        confirmLabel={t("settings.restoreDefaults2")}
        loading={busy}
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />
      <ConfirmDialog
        open={!!roleToDelete}
        title={t("settings.deleteRole")}
        message={t("settings.deleteTheRoleEveryoneWhoHas", { 0: roleToDelete?.name ?? "" })}
        confirmLabel={t("settings.deleteRole2")}
        loading={busy}
        onConfirm={deleteRole}
        onCancel={() => setRoleToDelete(null)}
      />
    </AppShell>
  );
}

/** The values of `shape`'s keys found in `values`. */
function pick<T extends Record<string, string>>(values: Record<string, string>, shape: T): Partial<T> {
  return Object.fromEntries(Object.keys(shape).filter((k) => values[k] != null).map((k) => [k, values[k]])) as Partial<T>;
}
