"use client";

import { useCallback, useEffect, useState } from "react";
import { Gauge, Pencil } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PlaceFilters } from "@/components/PlaceFields";
import { useToast } from "@/components/ToastProvider";
import {
  Button,
  EmptyState,
  Field,
  Figures,
  Input,
  Modal,
  Panel,
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Th,
  Toolbar,
  Tr,
  PhoneOnly,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { fmtNum, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePlaces } from "@/lib/usePlaces";

type ParishRow = {
  parishId: string;
  parish: string;
  presbytery: string;
  members: number;
  membersByHand: number;
  membersOffline: number;
  membersImported: number;
  households: number;
  gifts: number;
  giftsOffline: number;
  services: number;
  certificates: number;
  selfUpdates: number;
  activeUsers: number;
  accounts: number;
};
type TaskRow = { task: string; count: number; medianSeconds: number | null; p90Seconds: number | null; paperMinutes: number | null };
type PilotData = { from: string; to: string; parishes: ParishRow[]; tasks: TaskRow[] };

const TASKS = ["member_registration", "household_registration", "gift", "sacrament", "certificate", "monthly_report", "register_print"];

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** "3 min 20 s", "45 s", "1 h 5 min". */
function duration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 60) return t("pilot.sec", { s: seconds });
  const m = Math.floor(seconds / 60);
  if (m < 60) return seconds % 60 ? t("pilot.minSec", { m, s: seconds % 60 }) : t("pilot.min", { m });
  return t("pilot.hourMin", { h: Math.floor(m / 60), m: m % 60 });
}

/**
 * Pilot figures: how much each parish enters in the system, how many of its people use it,
 * and how long everyday tasks take now compared with paper. For the Synod's decision to extend the pilot.
 */
export default function PilotPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const places = usePlaces(!!user);
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const [range, setRange] = useState(() => ({ from: iso(new Date(Date.now() - 29 * 86400000)), to: iso(new Date()) }));
  const [data, setData] = useState<PilotData | null>(null);
  const [loading, setLoading] = useState(true);
  const [baselineOpen, setBaselineOpen] = useState(false);
  const [baseline, setBaseline] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const canSetBaseline = authService.can("SETTINGS", "UPDATE") && !user?.presbyteryId && !user?.parishId;

  const load = useCallback(() => {
    setLoading(true);
    api
      .get<PilotData>("/pilot", { params: { ...range, presbyteryId: place.presbyteryId || undefined, parishId: place.parishId || undefined } })
      .then((r) => setData(r.data))
      .catch((err) => addToast(apiError(err), "error"))
      .finally(() => setLoading(false));
  }, [range, place, addToast]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const openBaseline = () => {
    setBaseline(Object.fromEntries(TASKS.map((k) => [k, String(data?.tasks.find((x) => x.task === k)?.paperMinutes ?? "")])));
    setBaselineOpen(true);
  };

  const saveBaseline = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/pilot/baseline", baseline);
      setBaselineOpen(false);
      load();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;
  const rows = data?.parishes ?? [];
  const sum = (k: keyof ParishRow) => rows.reduce((n, r) => n + (r[k] as number), 0);
  const users = sum("activeUsers");
  const accounts = sum("accounts");

  return (
    <AppShell title={t("pilot.title")} subtitle={t("pilot.subtitle")}>
      <div className="flex flex-col gap-5">
        <Panel flush>
          <Toolbar>
            <Field label={t("pilot.from")} className="md:w-44"><Input type="date" value={range.from} max={range.to} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></Field>
            <Field label={t("pilot.to")} className="md:w-44"><Input type="date" value={range.to} min={range.from} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></Field>
            <div className="flex flex-col gap-3 md:flex-row md:self-end">
              <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
            </div>
          </Toolbar>
          <div className="p-5">
            <Figures
              items={[
                { label: t("pilot.membersEntered"), value: fmtNum(sum("members")), note: t("pilot.membersSplit", { hand: fmtNum(sum("membersByHand")), offline: fmtNum(sum("membersOffline")), imported: fmtNum(sum("membersImported")) }) },
                { label: t("pilot.households"), value: fmtNum(sum("households")) },
                { label: t("pilot.gifts"), value: fmtNum(sum("gifts")), note: t("pilot.offlineN", { n: fmtNum(sum("giftsOffline")) }) },
                { label: t("pilot.certificates"), value: fmtNum(sum("certificates")), note: t("pilot.servicesN", { n: fmtNum(sum("services")) }) },
                { label: t("pilot.activeUsers"), value: fmtNum(users), note: accounts ? t("pilot.ofAccounts", { n: fmtNum(accounts), pct: Math.round((users / accounts) * 100) }) : undefined },
              ]}
            />
          </div>
        </Panel>

        <Panel flush title={t("pilot.byParish")} description={t("pilot.byParishNote")}>
          <Table phoneHide={[1, 2, 3, 4, 5]} label={t("pilot.byParish")}>
            <THead>
              <Th>{t("common.parish")}</Th>
              <Th align="right">{t("pilot.membersEntered")}</Th>
              <Th align="right">{t("pilot.households")}</Th>
              <Th align="right">{t("pilot.gifts")}</Th>
              <Th align="right">{t("pilot.certificates")}</Th>
              <Th align="right">{t("pilot.selfUpdates")}</Th>
              <Th align="right">{t("pilot.activeUsers")}</Th>
            </THead>
            <TBody>
              {loading && !rows.length ? (
                <TableState colSpan={7} loading />
              ) : !rows.length ? (
                <TableState colSpan={7} empty={<EmptyState icon={<Gauge />} title={t("pilot.nothing")} description={t("pilot.nothingNote")} />} />
              ) : (
                rows.map((r) => (
                  <Tr key={r.parishId}>
                    <Td>
                      <div className="font-medium">{r.parish}</div>
                      <div className="text-sm text-ink-3">{r.presbytery}</div>
                      <PhoneOnly>{t("pilot.phoneLine", { members: fmtNum(r.members), gifts: fmtNum(r.gifts), users: fmtNum(r.activeUsers) })}</PhoneOnly>
                    </Td>
                    <Td align="right">
                      <div>{fmtNum(r.members)}</div>
                      {(r.membersOffline > 0 || r.membersImported > 0) && (
                        <div className="text-sm text-ink-3">{t("pilot.offlineImported", { offline: fmtNum(r.membersOffline), imported: fmtNum(r.membersImported) })}</div>
                      )}
                    </Td>
                    <Td align="right">{fmtNum(r.households)}</Td>
                    <Td align="right">{fmtNum(r.gifts)}</Td>
                    <Td align="right">{fmtNum(r.certificates)}</Td>
                    <Td align="right">{fmtNum(r.selfUpdates)}</Td>
                    <Td align="right">{fmtNum(r.activeUsers)}{r.accounts ? <span className="text-ink-3"> / {fmtNum(r.accounts)}</span> : null}</Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
        </Panel>

        <Panel
          flush
          title={t("pilot.timesTitle")}
          description={t("pilot.timesNote")}
          actions={canSetBaseline && <Button size="sm" variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={openBaseline}>{t("pilot.setPaper")}</Button>}
        >
          <Table phoneHide={[1, 3]} label={t("pilot.timesTitle")}>
            <THead>
              <Th>{t("pilot.task")}</Th>
              <Th align="right">{t("pilot.measured")}</Th>
              <Th align="right">{t("pilot.typical")}</Th>
              <Th align="right">{t("pilot.slow")}</Th>
              <Th align="right">{t("pilot.onPaper")}</Th>
            </THead>
            <TBody>
              {(data?.tasks ?? []).map((x) => (
                <Tr key={x.task}>
                  <Td className="font-medium">{t(`pilot.tasks.${x.task}`)}</Td>
                  <Td align="right">{fmtNum(x.count)}</Td>
                  <Td align="right">{duration(x.medianSeconds)}</Td>
                  <Td align="right">{duration(x.p90Seconds)}</Td>
                  <Td align="right">{x.paperMinutes ? t("pilot.min", { m: fmtNum(x.paperMinutes) }) : <span className="text-ink-3">—</span>}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Panel>
      </div>

      <Modal
        open={baselineOpen}
        onClose={() => setBaselineOpen(false)}
        title={t("pilot.setPaper")}
        description={t("pilot.setPaperNote")}
        onSubmit={saveBaseline}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBaselineOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("common.saveChanges")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {TASKS.map((k) => (
            <Field key={k} label={t(`pilot.tasks.${k}`)} hint={t("pilot.minutes")}>
              <Input type="number" min={0} step="0.5" inputMode="decimal" value={baseline[k] ?? ""} onChange={(e) => setBaseline((b) => ({ ...b, [k]: e.target.value }))} />
            </Field>
          ))}
        </div>
      </Modal>
    </AppShell>
  );
}
