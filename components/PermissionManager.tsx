"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { useToast } from "@/components/ToastProvider";
import { useI18n } from "@/lib/i18n";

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
        try {
            await api.post("/permissions", { userId, resource, action, ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}) });
            addToast(t("permissions.granted"), "success");
            setExpiresAt("");
            load();
        } catch (err) {
            addToast(apiError(err), "error");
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
        <div className="space-y-6">
            <p className="text-sm text-gray-600">{t("permissions.intro", { name: userName })}</p>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                    <label className="label">{t("permissions.area")}</label>
                    <select className="input" value={resource} onChange={(e) => setResource(e.target.value)}>
                        {options("permissionResource").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>
                <div>
                    <label className="label">{t("permissions.action")}</label>
                    <select className="input" value={action} onChange={(e) => setAction(e.target.value)}>
                        {options("permissionAction").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                </div>
                <div>
                    <label className="label">{t("permissions.until")}</label>
                    <input type="date" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
                </div>
                <button type="button" onClick={grant} className="btn-epr flex items-center justify-center gap-2 py-2.5">
                    <Plus className="h-4 w-4" /> {t("permissions.grant")}
                </button>
            </div>

            <div className="border border-gray-100 rounded-xl divide-y divide-gray-100">
                {loading ? (
                    <p className="p-4 text-sm text-gray-400">{t("common.loading")}</p>
                ) : permissions.length === 0 ? (
                    <p className="p-4 text-sm text-gray-400">{t("permissions.none")}</p>
                ) : (
                    permissions.map((p) => (
                        <div key={p.id} className="flex items-center justify-between p-4">
                            <div>
                                <p className="text-sm font-semibold text-gray-800">
                                    {tEnum("permissionAction", p.action)} · {tEnum("permissionResource", p.resource)}
                                </p>
                                {p.expiresAt && <p className="text-xs text-gray-500">{t("permissions.expires", { date: date(p.expiresAt) })}</p>}
                            </div>
                            <button type="button" onClick={() => revoke(p.id)} title={t("permissions.revoke")} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
