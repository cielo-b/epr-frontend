"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileUp, Play, RotateCcw, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  Field,
  Notice,
  Pagination,
  Panel,
  SearchSelect,
  TBody,
  THead,
  Table,
  TableState,
  Tabs,
  Td,
  Th,
  Tr,
  type Tone,
} from "@/components/ui";
import api from "@/lib/api";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { fmtDate, fmtNum, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePlaces } from "@/lib/usePlaces";

const SHEETS = ["households", "members", "baptisms", "confirmations", "marriages", "funerals"] as const;
type Sheet = (typeof SHEETS)[number];

type Row = {
  sheet: Sheet;
  row: number;
  data: Record<string, any>;
  errors: string[];
  duplicateOf?: string;
  keep?: boolean;
  status?: "done" | "failed" | "skipped";
  resultNumber?: string;
  error?: string;
};
type Counts = { total: number; ready: number; errors: number; duplicates: number; done: number; failed: number; skipped: number };
type Job = {
  id: string;
  parishId: string;
  parishName?: string;
  fileName: string;
  status: "checked" | "saving" | "stopped" | "done";
  createdByName?: string;
  createdAt: string;
  summary: Partial<Record<Sheet, Counts>>;
  rows?: Row[];
};

const STATUS_TONE: Record<Job["status"], Tone> = { checked: "neutral", saving: "brand", stopped: "warn", done: "ok" };
const PAGE = 25;

/** Who or what a row is about, from whichever columns it has. */
function rowName(d: Record<string, any>) {
  const person = [d.firstName, d.middleName, d.lastName].filter(Boolean).join(" ");
  return d.name || person || d.memberName || d.membershipNumber || d.memberRef || d.householdRef || "—";
}

/** "members:12" means row 12 of the members sheet; anything else is a number already in the register. */
function copyOf(dup: string) {
  const m = /^([a-z]+):(\d+)$/.exec(dup);
  return m ? t("migration.copyOfRow", { sheet: t(`migration.sheet.${m[1]}`), row: m[2] }) : t("migration.copyOfRecord", { ref: dup });
}

/**
 * Bringing a parish's paper registers in at once: the parish fills the workbook, the system checks
 * every row and points out errors and likely copies, and saving can stop and carry on.
 */
export default function MigrationPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const places = usePlaces(!!user);
  const [parishId, setParishId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [checking, setChecking] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [tab, setTab] = useState<"errors" | "duplicates" | "failed" | "saved">("errors");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Job | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!parishId && places.parishes.length === 1) setParishId(places.parishes[0].id);
  }, [places.parishes, parishId]);

  const loadJobs = useCallback(() => {
    api.get<Job[]>("/data/migration").then((r) => setJobs(r.data)).catch(() => setJobs([]));
  }, []);
  useEffect(() => {
    if (user) loadJobs();
  }, [user, loadJobs]);

  const openJob = useCallback(async (id: string) => {
    try {
      const { data } = await api.get<Job>(`/data/migration/${id}`);
      setJob(data);
      return data;
    } catch (err) {
      addToast(apiError(err), "error");
      return null;
    }
  }, [addToast]);

  // While saving, check progress every two seconds.
  useEffect(() => {
    if (job?.status !== "saving") return;
    const timer = setInterval(async () => {
      const next = await openJob(job.id);
      if (next && next.status !== "saving") {
        loadJobs();
        addToast(next.status === "done" ? t("migration.finished") : t("migration.stoppedNote"), next.status === "done" ? "success" : "info");
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [job?.status, job?.id, openJob, loadJobs, addToast]);

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !parishId) return;
    setChecking(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("parishId", parishId);
      const { data } = await api.post<Job>("/data/migration", body);
      setJob(data);
      setPage(1);
      const first = (["errors", "duplicates"] as const).find((k) => Object.values(data.summary).some((c) => c && c[k] > 0));
      setTab(first ?? "errors");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      loadJobs();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setChecking(false);
    }
  };

  const act = async (path: string, ok?: string) => {
    if (!job) return;
    setBusy(true);
    try {
      await api.post(`/data/migration/${job.id}/${path}`, {});
      if (ok) addToast(ok, "success");
      await openJob(job.id);
      loadJobs();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const keep = async (r: Row, value: boolean) => {
    if (!job) return;
    setJob({ ...job, rows: job.rows?.map((x) => (x.sheet === r.sheet && x.row === r.row ? { ...x, keep: value } : x)) });
    try {
      await api.post(`/data/migration/${job.id}/keep`, { sheet: r.sheet, row: r.row, keep: value });
      openJob(job.id);
    } catch (err) {
      addToast(apiError(err), "error");
      openJob(job.id);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api.delete(`/data/migration/${toDelete.id}`);
      if (job?.id === toDelete.id) setJob(null);
      setToDelete(null);
      loadJobs();
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  const total = useMemo(() => {
    const out: Counts = { total: 0, ready: 0, errors: 0, duplicates: 0, done: 0, failed: 0, skipped: 0 };
    for (const c of Object.values(job?.summary ?? {})) if (c) for (const k of Object.keys(out) as (keyof Counts)[]) out[k] += c[k];
    return out;
  }, [job]);

  const shown = useMemo(() => {
    const rows = job?.rows ?? [];
    if (tab === "errors") return rows.filter((r) => !r.status && r.errors.length);
    if (tab === "duplicates") return rows.filter((r) => !r.status && !r.errors.length && r.duplicateOf);
    if (tab === "failed") return rows.filter((r) => r.status === "failed");
    return rows.filter((r) => r.status === "done");
  }, [job, tab]);

  if (!user) return null;
  const saving = job?.status === "saving";
  const toSave = total.ready - total.done;

  return (
    <AppShell title={t("migration.title")} subtitle={t("migration.subtitle")}>
      <div className="flex flex-col gap-5">
        <Panel title={t("migration.stepsTitle")} description={t("migration.stepsNote")}>
          <form onSubmit={check} className="flex flex-col gap-4 md:flex-row md:items-end">
            <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => downloadFile("/data/migration/template", "parish_registers.xlsx").catch((err) => addToast(apiError(err), "error"))}>
              {t("migration.template")}
            </Button>
            <Field label={t("common.parish")} required className="md:w-72">
              <SearchSelect value={parishId} onChange={setParishId} options={places.parishOptions()} required />
            </Field>
            <Field label={t("migration.file")} required className="md:flex-1">
              <input
                ref={fileInput}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-base text-ink-2 file:mr-3 file:rounded-control file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-ink"
                required
              />
            </Field>
            <Button type="submit" icon={<FileUp className="h-4 w-4" />} loading={checking} disabled={!file || !parishId}>{t("migration.check")}</Button>
          </form>
          <p className="mt-3 text-sm text-ink-3">{t("migration.startSmall")}</p>
        </Panel>

        {job && (
          <Panel
            flush
            title={job.fileName}
            description={`${job.parishName ?? places.parishes.find((p) => p.id === job.parishId)?.name ?? ""}, ${fmtDate(job.createdAt, true)}`}
            actions={<Badge tone={STATUS_TONE[job.status]}>{t(`migration.status.${job.status}`)}</Badge>}
          >
            <Table label={t("migration.summary")}>
              <THead>
                <Th>{t("migration.sheetCol")}</Th>
                <Th align="right">{t("migration.rows")}</Th>
                <Th align="right">{t("migration.ready")}</Th>
                <Th align="right">{t("migration.problems")}</Th>
                <Th align="right">{t("migration.copies")}</Th>
                <Th align="right">{t("migration.saved")}</Th>
                <Th align="right">{t("migration.failed")}</Th>
              </THead>
              <TBody>
                {SHEETS.filter((s) => job.summary[s]).map((s) => {
                  const c = job.summary[s]!;
                  return (
                    <Tr key={s}>
                      <Td className="font-medium">{t(`migration.sheet.${s}`)}</Td>
                      <Td align="right">{fmtNum(c.total)}</Td>
                      <Td align="right">{fmtNum(c.ready)}</Td>
                      <Td align="right" className={c.errors ? "text-bad" : undefined}>{fmtNum(c.errors)}</Td>
                      <Td align="right" className={c.duplicates ? "text-warn" : undefined}>{fmtNum(c.duplicates)}</Td>
                      <Td align="right">{fmtNum(c.done)}</Td>
                      <Td align="right" className={c.failed ? "text-bad" : undefined}>{fmtNum(c.failed)}</Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>

            <div className="flex flex-col gap-3 border-t border-line-soft px-5 py-4">
              {saving ? (
                <Notice tone="info">{t("migration.savingNote", { done: fmtNum(total.done), total: fmtNum(total.ready) })}</Notice>
              ) : job.status === "stopped" ? (
                <Notice tone="warn">{t("migration.stoppedNote")}</Notice>
              ) : total.errors > 0 ? (
                <Notice tone="info">{t("migration.errorsNote", { n: fmtNum(total.errors) })}</Notice>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {!saving && toSave > 0 && (
                  <Button icon={<Play className="h-4 w-4" />} loading={busy} onClick={() => act("save")}>
                    {job.status === "checked" ? t("migration.save", { n: fmtNum(toSave) }) : t("migration.carryOn", { n: fmtNum(toSave) })}
                  </Button>
                )}
                {!saving && total.failed > 0 && (
                  <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} loading={busy} onClick={() => act("retry", t("migration.retryReady"))}>
                    {t("migration.retry", { n: fmtNum(total.failed) })}
                  </Button>
                )}
                {!saving && (
                  <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => setToDelete(job)}>{t("migration.forget")}</Button>
                )}
              </div>
            </div>

            <Tabs
              className="px-5"
              value={tab}
              onChange={(v) => { setTab(v); setPage(1); }}
              items={[
                { value: "errors", label: t("migration.problems"), count: total.errors },
                { value: "duplicates", label: t("migration.copies"), count: (job.rows ?? []).filter((r) => !r.status && !r.errors.length && r.duplicateOf).length },
                { value: "failed", label: t("migration.failed"), count: total.failed },
                { value: "saved", label: t("migration.saved"), count: total.done },
              ]}
            />
            <Table label={t("migration.rowsTitle")}>
              <THead>
                <Th>{t("migration.where")}</Th>
                <Th>{t("migration.record")}</Th>
                <Th>{tab === "saved" ? t("migration.number") : tab === "duplicates" ? t("migration.looksLike") : t("migration.whatToFix")}</Th>
                {tab === "duplicates" && <Th>{t("migration.keepCol")}</Th>}
              </THead>
              <TBody>
                {!shown.length ? (
                  <TableState colSpan={tab === "duplicates" ? 4 : 3} empty={t(`migration.empty.${tab}`)} />
                ) : (
                  shown.slice((page - 1) * PAGE, page * PAGE).map((r) => (
                    <Tr key={`${r.sheet}:${r.row}`}>
                      <Td className="whitespace-nowrap text-ink-2">{t(`migration.sheet.${r.sheet}`)}, {t("migration.rowN", { n: r.row })}</Td>
                      <Td>
                        <div className="font-medium">{rowName(r.data)}</div>
                        {(r.data.dateOfBirth || r.data.date) && <div className="text-sm text-ink-3">{fmtDate(r.data.date || r.data.dateOfBirth)}</div>}
                      </Td>
                      <Td>
                        {tab === "saved" ? (
                          r.resultNumber || "—"
                        ) : tab === "duplicates" ? (
                          copyOf(r.duplicateOf!)
                        ) : tab === "failed" ? (
                          <span className="text-bad">{r.error}</span>
                        ) : (
                          <ul className="list-disc pl-4 text-bad">{r.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                        )}
                      </Td>
                      {tab === "duplicates" && (
                        <Td>
                          <Checkbox label={t("migration.keep")} checked={!!r.keep} disabled={saving} onChange={(e) => keep(r, e.target.checked)} />
                        </Td>
                      )}
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
            {shown.length > PAGE && (
              <Pagination page={page} pages={Math.ceil(shown.length / PAGE)} total={shown.length} pageSize={PAGE} onPage={setPage} />
            )}
          </Panel>
        )}

        <Panel flush title={t("migration.past")}>
          <Table phoneHide={[1, 2, 3]} label={t("migration.past")}>
            <THead>
              <Th>{t("migration.file")}</Th>
              <Th>{t("common.parish")}</Th>
              <Th>{t("migration.by")}</Th>
              <Th align="right">{t("migration.saved")}</Th>
              <Th>{t("common.status")}</Th>
            </THead>
            <TBody>
              {!jobs.length ? (
                <TableState colSpan={5} empty={<EmptyState icon={<FileUp />} title={t("migration.noneYet")} description={t("migration.noneYetNote")} />} />
              ) : (
                jobs.map((j) => {
                  const done = Object.values(j.summary).reduce((n, c) => n + (c?.done ?? 0), 0);
                  const rows = Object.values(j.summary).reduce((n, c) => n + (c?.total ?? 0), 0);
                  return (
                    <Tr key={j.id}>
                      <Td>
                        <button type="button" className="text-left font-medium hover:underline" onClick={() => { openJob(j.id); setPage(1); }}>{j.fileName}</button>
                        <div className="text-sm text-ink-3">{fmtDate(j.createdAt, true)}</div>
                      </Td>
                      <Td>{j.parishName ?? "—"}</Td>
                      <Td className="text-ink-2">{j.createdByName ?? "—"}</Td>
                      <Td align="right">{fmtNum(done)} / {fmtNum(rows)}</Td>
                      <Td><Badge tone={STATUS_TONE[j.status]}>{t(`migration.status.${j.status}`)}</Badge></Td>
                    </Tr>
                  );
                })
              )}
            </TBody>
          </Table>
        </Panel>
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title={t("migration.forget")}
        message={t("migration.forgetNote")}
        confirmLabel={t("migration.forget")}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
