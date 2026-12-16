"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Badge, Button, Field, Modal, Panel, Select, TBody, THead, Table, TableState, Td, Textarea, Th, statusTone } from "@/components/ui";
import api from "@/lib/api";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtDate, t, tEnum } from "@/lib/i18n";

type Request = { id: string; code: string; type: string; status: string; details: string; response: string | null; dueDate: string; createdAt: string };

/** The member's rights over their personal data: a full copy now, or a request to the parish. */
export function MyDataPanel() {
  const { addToast } = useToast();
  const [items, setItems] = useState<Request[] | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ type: "correction", details: "" });
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [shown, setShown] = useState<Request | null>(null);

  const load = useCallback(() => {
    api
      .get<Request[]>("/me/data-requests")
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  }, []);
  useEffect(load, [load]);

  const download = async () => {
    setDownloading(true);
    try {
      await downloadFile("/me/data", `my-data-${new Date().toISOString().slice(0, 10)}.json`);
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setDownloading(false);
    }
  };

  const submit = async () => {
    setSaving(true);
    try {
      await api.post("/me/data-requests", form);
      addToast(t("privacy.sent"), "success");
      setOpen(false);
      setForm({ type: "correction", details: "" });
      load();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      flush
      title={t("privacy.mine")}
      description={t("privacy.mineHint")}
      actions={
        <>
          <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} loading={downloading} onClick={download}>
            {t("privacy.download")}
          </Button>
          <Button size="sm" icon={<ShieldCheck className="h-4 w-4" />} onClick={() => setOpen(true)}>
            {t("privacy.ask")}
          </Button>
        </>
      }
    >
      <Table phoneHide={[2, 3, 4]} label={t("privacy.mine")}>
        <THead>
          <Th>{t("privacy.code")}</Th>
          <Th>{t("privacy.type")}</Th>
          <Th>{t("privacy.sentOn")}</Th>
          <Th>{t("privacy.due")}</Th>
          <Th>{t("common.status")}</Th>
        </THead>
        <TBody>
          {!items?.length ? (
            <TableState colSpan={5} loading={!items} empty={t("privacy.none")} />
          ) : (
            items.map((r) => (
              <tr key={r.id} className="cursor-pointer border-t border-line hover:bg-surface-2" onClick={() => setShown(r)}>
                <Td className="whitespace-nowrap font-medium tabular-nums">{r.code}</Td>
                <Td>{tEnum("dataRequestType", r.type)}</Td>
                <Td>{fmtDate(r.createdAt)}</Td>
                <Td>{fmtDate(r.dueDate)}</Td>
                <Td>
                  <Badge tone={statusTone(r.status)}>{tEnum("dataRequestStatus", r.status)}</Badge>
                </Td>
              </tr>
            ))
          )}
        </TBody>
      </Table>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("privacy.ask")}
        description={t("privacy.askHint")}
        onSubmit={submit}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" loading={saving} disabled={form.details.trim().length < 5}>{t("privacy.send")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label={t("privacy.type")}>
            <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              {enumOptions("dataRequestType").map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </Field>
          <Field label={t("privacy.details")} hint={t("privacy.detailsHint")}>
            <Textarea rows={5} maxLength={2000} value={form.details} onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      <Modal open={!!shown} onClose={() => setShown(null)} title={shown ? `${shown.code} · ${tEnum("dataRequestType", shown.type)}` : ""}>
        {shown && (
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <p className="mb-1 font-medium text-ink">{t("privacy.youWrote")}</p>
              <p className="whitespace-pre-wrap text-ink-2">{shown.details}</p>
            </div>
            <div>
              <p className="mb-1 font-medium text-ink">{t("privacy.answer")}</p>
              <p className="whitespace-pre-wrap text-ink-2">{shown.response || t("privacy.noAnswerYet", { date: fmtDate(shown.dueDate) })}</p>
            </div>
          </div>
        )}
      </Modal>
    </Panel>
  );
}
