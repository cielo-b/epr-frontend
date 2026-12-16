"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { useToast } from "@/components/ToastProvider";
import { useI18n } from "@/lib/i18n";
import { Button, Field, IconButton, Input, Select, TBody, THead, Table, TableState, Td, Th, Tr } from "./ui";

interface Permission {
  id: string;
  resource: string;
  action: string;
  expiresAt?: string | null;
}

/**
 * Extra permissions given to one person on top of what their role allows.
 * Only the system administrator can change them (the API enforces this too).
 */
export default function PermissionManager({ userId, userName }: { userId: string; userName: string }) {
  const { t, tEnum, options, date } = useI18n();
  const { addToast } = useToast();
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [resource, setResource] = useState("MEMBERS");
  const [action, setAction] = useState("VIEW");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/permissions/user/${userId}`);
      setPermissions(res.data);
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const grant = async () => {
    setBusy(true);
    try {
      await api.post("/permissions", { userId, resource, action, ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}) });
      addToast(t("permissions.granted"), "success");
      setExpiresAt("");
      load();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      await api.delete(`/permissions/${id}`);
      addToast(t("permissions.revoked"), "success");
      load();
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-base text-ink-2">{t("permissions.intro", { name: userName })}</p>

      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
        <Field label={t("permissions.area")}>
          <Select value={resource} onChange={(e) => setResource(e.target.value)}>
            {options("permissionResource").map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("permissions.action")}>
          <Select value={action} onChange={(e) => setAction(e.target.value)}>
            {options("permissionAction").map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("permissions.until")}>
          <Input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </Field>
        <Button icon={<Plus className="h-4 w-4" />} onClick={grant} loading={busy}>
          {t("permissions.grant")}
        </Button>
      </div>

      <div className="overflow-hidden rounded-panel border border-line">
        <Table phoneHide={[3]} label={t("users.extraPermissions")}>
          <THead>
            <Th>{t("permissions.area")}</Th>
            <Th>{t("permissions.action")}</Th>
            <Th>{t("permissions.until")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {loading ? (
              <TableState colSpan={4} loading />
            ) : !permissions.length ? (
              <TableState colSpan={4} empty={t("permissions.none")} />
            ) : (
              permissions.map((p) => (
                <Tr key={p.id}>
                  <Td>{tEnum("permissionResource", p.resource)}</Td>
                  <Td>{tEnum("permissionAction", p.action)}</Td>
                  <Td className="text-ink-2">{p.expiresAt ? date(p.expiresAt) : "—"}</Td>
                  <Td>
                    <div className="flex justify-end">
                      <IconButton label={t("permissions.revoke")} size="sm" tone="danger" onClick={() => revoke(p.id)}>
                        <Trash2 className="h-4 w-4" />
                      </IconButton>
                    </div>
                  </Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
      </div>
    </div>
  );
}
