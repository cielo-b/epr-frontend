"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, EmptyState, Field, Modal, Notice, Pagination, Panel, SearchInput, Segmented, Select, TBody, THead, Table, TableState, Td, Textarea, Th, Toolbar, Tr, statusTone, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtDate, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";

type Req = {
  id: string; code: string; type: string; status: string; details: string; response: string | null; requesterName: string; dueDate: string; createdAt: string;
  handledByName: string | null; closedAt: string | null; parish?: { id: string; name: string } | null;
};

const OPEN = ["received", "in_progress"];
const today = () => new Date().toISOString().slice(0, 10);

/** Requests from members about their personal data, oldest deadline first. */
export default function DataRequestsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [status, setStatus] = useState("open");
  const list = usePagedList<Req>("/data-requests", { enabled: !!user, filters: { status: status || undefined } });
  const [editing, setEditing] = useState<{ r: Req; status: string; response: string } | null>(null);
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const closing = editing && !OPEN.includes(editing.status);
  const save = async () => {
    if (!editing) return;
    if (closing && !editing.response.trim()) return addToast(t("privacy.closeNeedsAnswer"), "error");
    setSaving(true);
    try {
      await api.patch(`/data-requests/${editing.r.id}`, { status: editing.status, response: editing.response.trim() || undefined });
      addToast(t("privacy.saved"), "success");
      setEditing(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title={t("privacy.title")} subtitle={t("privacy.subtitle")}>
      <Notice tone="info" className="mb-4">{t("privacy.lawNote")}</Notice>
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("privacy.searchHint")} className="md:w-80" />
          <Segmented
            label={t("common.status")}
            value={status}
            onChange={setStatus}
            items={[
              { value: "open", label: t("privacy.open") },
              { value: "completed", label: tEnum("dataRequestStatus", "completed") },
              { value: "refused", label: tEnum("dataRequestStatus", "refused") },
              { value: "", label: t("privacy.all") },
            ]}
          />
        </Toolbar>
        <Table phoneHide={[2, 3, 4, 5]} label={t("privacy.title")}>
          <THead>
            <Th>{t("privacy.code")}</Th>
            <Th>{t("privacy.who")}</Th>
            <Th>{t("privacy.type")}</Th>
            <Th>{t("privacy.sentOn")}</Th>
            <Th>{t("privacy.due")}</Th>
            <Th>{t("common.status")}</Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={6} loading />
            ) : !list.items.length ? (
              <TableState colSpan={6} empty={list.query ? t("common.noResults") : <EmptyState icon={<ShieldCheck />} title={t("privacy.none")} />} />
            ) : (
              list.items.map((r) => {
                const late = OPEN.includes(r.status) && r.dueDate < today();
                return (
                  <Tr key={r.id} onClick={() => setEditing({ r, status: r.status === "received" ? "in_progress" : r.status, response: r.response ?? "" })}>
                    <Td className="font-medium tabular-nums">
                      <span className="whitespace-nowrap">{r.code}</span>
                      <PhoneOnly className="font-normal">{r.requesterName}, {tEnum("dataRequestType", r.type)}</PhoneOnly>
                    </Td>
                    <Td>
                      <div>{r.requesterName}</div>
                      {r.parish && <div className="text-sm text-ink-2">{r.parish.name}</div>}
                    </Td>
                    <Td>{tEnum("dataRequestType", r.type)}</Td>
                    <Td className="text-ink-2">{fmtDate(r.createdAt)}</Td>
                    <Td className={late ? "font-medium text-bad" : "text-ink-2"}>
                      {fmtDate(r.dueDate)}
                      {late && <span className="ml-2"><Badge tone="bad">{t("privacy.late")}</Badge></span>}
                    </Td>
                    <Td>
                      <Badge tone={statusTone(r.status)}>{tEnum("dataRequestStatus", r.status)}</Badge>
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
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `${editing.r.code} · ${editing.r.requesterName}` : ""}
        description={t("privacy.handleHint")}
        onSubmit={save}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t("common.cancel")}</Button>
            <Button type="submit" loading={saving}>{t("privacy.save")}</Button>
          </>
        }
      >
        {editing && (
          <div className="flex flex-col gap-4">
            <div className="rounded-md border border-line bg-surface-2 p-4 text-sm">
              <p className="mb-1 font-medium text-ink">{tEnum("dataRequestType", editing.r.type)}</p>
              <p className="whitespace-pre-wrap text-ink-2">{editing.r.details}</p>
              <p className="mt-2 text-ink-3">{t("privacy.due")}: {fmtDate(editing.r.dueDate)}</p>
            </div>
            <Field label={t("privacy.newStatus")}>
              <Select value={editing.status} onChange={(e) => setEditing((s) => s && { ...s, status: e.target.value })}>
                {enumOptions("dataRequestStatus").map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>
            <Field label={t("privacy.answer")}>
              <Textarea rows={5} maxLength={4000} value={editing.response} onChange={(e) => setEditing((s) => s && { ...s, response: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
