"use client";

import { useState } from "react";
import { Eye, History } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  DetailList,
  EmptyState,
  IconButton,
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
} from "@/components/ui";
import { enumOptions, fmtDate, fmtMoney, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";

interface AuditLog {
  id: string;
  action: string;
  module: string;
  description: string;
  timestamp: string;
  recordId?: string | null;
  actor?: { firstName: string; lastName: string; email?: string } | null;
  actorName?: string | null;
  outcome?: string | null;
  ipAddress?: string | null;
  payload: unknown;
}

const who = (log: AuditLog) =>
  log.actor
    ? `${log.actor.firstName} ${log.actor.lastName}`
    : log.actorName || (log.outcome === "failure" ? t("auditLog.failedSignIn") : t("auditLog.system"));

/** A short, readable "what" for an entry, from the data that was sent. */
const what = (log: AuditLog): string => {
  const p = (log.payload ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof p[k] === "string" && p[k] ? String(p[k]) : "");
  const name = [str("firstName"), str("lastName")].filter(Boolean).join(" ");
  const label = str("title") || str("name") || name || str("description");
  const parts = [label];
  if (p.type && typeof p.type === "string") parts.push(tEnum(log.module === "sacraments" ? "sacramentType" : log.module === "events" ? "eventType" : "contributionType", p.type));
  if (p.amount != null) parts.push(fmtMoney(Number(p.amount)));
  const text = parts.filter(Boolean).join(", ");
  if (text) return text;
  if (log.action === "UPDATE") {
    const keys = Object.keys(p);
    if (keys.length) return keys.length === 1 ? t("auditLog.changedField") : t("auditLog.changedFields", { 0: keys.length });
  }
  return "";
};

export default function AuditLogsPage() {
  const user = useCurrentUser();
  const [module, setModule] = useState("");
  const [action, setAction] = useState("");
  const [range, setRange] = useState({ startDate: "", endDate: "" });
  const list = usePagedList<AuditLog>("/audit-logs", {
    enabled: !!user,
    // The end date is inclusive: stretch it to the end of that day.
    filters: { module, action, startDate: range.startDate, endDate: range.endDate ? `${range.endDate}T23:59:59` : "" },
  });
  const [open, setOpen] = useState<AuditLog | null>(null);

  if (!user) return null;
  const filtered = !!(list.query || module || action || range.startDate || range.endDate);

  return (
    <AppShell title={t("auditLog.activityLog")} subtitle={t("auditLog.whoDidWhatInTheSystem")}>
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchActivity")} className="md:w-72" />
          <Select value={module} onChange={(e) => setModule(e.target.value)} aria-label={t("common.area")} className="md:w-48">
            <option value="">{t("auditLog.allAreas")}</option>
            {enumOptions("auditModule").map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
          <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label={t("auditLog.action")} className="md:w-44">
            <option value="">{t("auditLog.allActions")}</option>
            {enumOptions("auditAction").map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
          <Input
            type="date"
            aria-label={t("field.fromDate")}
            value={range.startDate}
            max={range.endDate || undefined}
            onChange={(e) => setRange((r) => ({ ...r, startDate: e.target.value }))}
            className="md:w-40"
          />
          <Input
            type="date"
            aria-label={t("field.toDate")}
            value={range.endDate}
            min={range.startDate || undefined}
            onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))}
            className="md:w-40"
          />
        </Toolbar>
        <Table phoneHide={[3, 4, 5]} label={t("auditLog.activityLog")}>
          <THead>
            <Th>{t("auditLog.when")}</Th>
            <Th>{t("auditLog.who")}</Th>
            <Th>{t("common.area")}</Th>
            <Th>{t("auditLog.action")}</Th>
            <Th>{t("auditLog.summary")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={6} loading />
            ) : !list.items.length ? (
              <TableState colSpan={6} empty={filtered ? t("common.noResults") : <EmptyState icon={<History />} title={t("list.noActivity")} />} />
            ) : (
              list.items.map((log) => (
                <Tr key={log.id}>
                  <Td className="text-ink-2 sm:whitespace-nowrap">{fmtDate(log.timestamp, true)}</Td>
                  <Td>
                    <div className={log.outcome === "failure" ? "text-bad" : undefined}>{who(log)}</div>
                    {log.ipAddress && <div className="text-sm text-ink-3">{log.ipAddress}</div>}
                  </Td>
                  <Td>{tEnum("auditModule", log.module)}</Td>
                  <Td>
                    <Badge tone={log.outcome === "failure" ? "bad" : log.action === "DELETE" ? "warn" : "neutral"}>{tEnum("auditAction", log.action)}</Badge>
                  </Td>
                  <Td className="max-w-md">
                    <span className="line-clamp-2">{what(log) || <span className="text-ink-3">—</span>}</span>
                  </Td>
                  <Td>
                    <div className="flex justify-end">
                      <IconButton label={t("auditLog.entryDetails")} size="sm" onClick={() => setOpen(log)}>
                        <Eye className="h-4 w-4" />
                      </IconButton>
                    </div>
                  </Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
        <Pagination {...list.pager} />
      </Panel>

      <Modal
        open={!!open}
        onClose={() => setOpen(null)}
        title={t("auditLog.entryDetails")}
        description={open ? fmtDate(open.timestamp, true) : undefined}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setOpen(null)}>{t("common.close")}</Button>}
      >
        {open && (
          <div className="flex flex-col gap-5">
            <DetailList
              items={[
                { label: t("auditLog.who"), value: who(open) },
                { label: t("common.area"), value: tEnum("auditModule", open.module) },
                { label: t("auditLog.action"), value: tEnum("auditAction", open.action) },
                ...(what(open) ? [{ label: t("auditLog.summary"), value: what(open) }] : []),
                { label: t("auditLog.technicalDetail"), value: <span className="figures text-sm text-ink-2">{open.description}</span> },
                ...(open.ipAddress ? [{ label: t("auditLog.ipAddress"), value: open.ipAddress }] : []),
                { label: t("auditLog.entryNumber"), value: <span className="figures text-sm">{open.id}</span> },
              ]}
            />
            {open.payload != null && (
              <div>
                <div className="mb-2 text-sm font-medium text-ink-2">{t("auditLog.dataSent")}</div>
                <pre className="scrollbar-thin max-h-72 overflow-auto rounded-control border border-line bg-paper p-3 text-sm text-ink">
                  {JSON.stringify(open.payload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
