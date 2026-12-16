"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Church, Map, Trash2, User as UserIcon } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Button, Field, FieldRow, IconButton, Modal, SearchSelect, Select } from "@/components/ui";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { t, tEnum } from "@/lib/i18n";
import { useCommunities, usePlaces } from "@/lib/usePlaces";

export type DriveShare = { id: string; targetType: "user" | "presbytery" | "parish" | "community"; targetId: string; targetName: string; role: "view" | "edit" };
type Person = { id: string; firstName: string; lastName: string; role: string };

const ICONS = { user: UserIcon, presbytery: Map, parish: Church, community: Building2 };

/** Share a file or folder with one person or with everyone in a presbytery, parish or community. */
export function ShareDialog({ item, onClose, onChanged }: { item: { id: string; name: string } | null; onClose: () => void; onChanged: () => void }) {
  const { addToast } = useToast();
  const places = usePlaces(!!item);
  const [shares, setShares] = useState<DriveShare[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [type, setType] = useState<DriveShare["targetType"]>("user");
  const [targetId, setTargetId] = useState("");
  const [presbyteryId, setPresbyteryId] = useState("");
  const [parishId, setParishId] = useState("");
  const [role, setRole] = useState<"view" | "edit">("view");
  const [saving, setSaving] = useState(false);
  const communities = useCommunities(type === "community" ? parishId : undefined);

  useEffect(() => {
    if (!item) return;
    setTargetId("");
    api.get<DriveShare[]>(`/drive/items/${item.id}/shares`).then((r) => setShares(r.data)).catch(() => setShares([]));
    api.get<Person[]>("/users/directory").then((r) => setPeople(r.data)).catch(() => setPeople([]));
  }, [item]);

  const options = useMemo(() => {
    if (type === "user") return people.map((p) => ({ value: p.id, label: `${p.firstName} ${p.lastName}`, detail: tEnum("role", p.role) }));
    if (type === "presbytery") return places.presbyteryOptions;
    if (type === "parish") return places.parishOptions(presbyteryId || undefined);
    return communities;
  }, [type, people, places, presbyteryId, communities]);

  const add = async () => {
    if (!item || !targetId) return;
    setSaving(true);
    try {
      const r = await api.post<DriveShare>(`/drive/items/${item.id}/shares`, { targetType: type, targetId, role });
      setShares((s) => [...s.filter((x) => x.id !== r.data.id), r.data]);
      setTargetId("");
      addToast(t("drive.shared", { 0: r.data.targetName }), "success");
      onChanged();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };
  const remove = async (s: DriveShare) => {
    try {
      await api.delete(`/drive/shares/${s.id}`);
      setShares((list) => list.filter((x) => x.id !== s.id));
      onChanged();
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  return (
    <Modal
      open={!!item}
      onClose={onClose}
      title={t("drive.shareTitle", { 0: item?.name ?? "" })}
      description={t("drive.shareHint")}
      size="lg"
      footer={<Button variant="secondary" onClick={onClose}>{t("common.close")}</Button>}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 rounded-control border border-line p-4">
          <FieldRow>
            <Field label={t("drive.shareWith")}>
              <Select
                value={type}
                onChange={(e) => {
                  setType(e.target.value as DriveShare["targetType"]);
                  setTargetId("");
                }}
              >
                <option value="user">{t("drive.aPerson")}</option>
                {places.presbyteryOptions.length > 0 && <option value="presbytery">{t("drive.aPresbytery")}</option>}
                {places.parishes.length > 0 && <option value="parish">{t("drive.aParish")}</option>}
                {places.parishes.length > 0 && <option value="community">{t("drive.aCommunity")}</option>}
              </Select>
            </Field>
            <Field label={t("drive.canThey")}>
              <Select value={role} onChange={(e) => setRole(e.target.value as "view" | "edit")}>
                <option value="view">{t("drive.view")}</option>
                <option value="edit">{t("drive.edit")}</option>
              </Select>
            </Field>
          </FieldRow>
          {(type === "parish" || type === "community") && places.manyPresbyteries && (
            <Field label={t("common.presbytery")}>
              <SearchSelect value={presbyteryId} onChange={(v) => { setPresbyteryId(v); setParishId(""); setTargetId(""); }} options={places.presbyteryOptions} emptyLabel={t("list.allPresbyteries")} />
            </Field>
          )}
          {type === "community" && (
            <Field label={t("common.parish")}>
              <SearchSelect value={parishId} onChange={(v) => { setParishId(v); setTargetId(""); }} options={places.parishOptions(presbyteryId || undefined)} placeholder={t("drive.chooseParish")} />
            </Field>
          )}
          <Field label={t(`drive.which${type[0].toUpperCase()}${type.slice(1)}`)}>
            <SearchSelect value={targetId} onChange={setTargetId} options={options} placeholder={t("drive.search")} disabled={type === "community" && !parishId} />
          </Field>
          <div>
            <Button onClick={add} loading={saving} disabled={!targetId}>{t("drive.share")}</Button>
          </div>
        </div>

        <div>
          <h3 className="mb-2 font-medium">{t("drive.whoHasAccess")}</h3>
          {!shares.length ? (
            <p className="text-ink-2">{t("drive.onlyYou")}</p>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {shares.map((s) => {
                const Icon = ICONS[s.targetType];
                return (
                  <li key={s.id} className="flex items-center gap-3 py-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{s.targetName}</div>
                      <div className="text-sm text-ink-2">
                        {t(`drive.kind${s.targetType[0].toUpperCase()}${s.targetType.slice(1)}`)} · {s.role === "edit" ? t("drive.edit") : t("drive.view")}
                      </div>
                    </div>
                    <IconButton label={t("drive.stopSharing")} size="sm" tone="danger" onClick={() => remove(s)}>
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
