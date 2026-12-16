"use client";

import { useState } from "react";
import { Download, Inbox, Mail } from "lucide-react";
import { RowActions } from "@/components/DataTransfer";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, ButtonLink, ConfirmDialog, DetailList, EmptyState, Modal, Pagination, Panel, SearchInput, Segmented, Select, TBody, THead, Table, TableState, Td, Th, Toolbar, Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { fmtDate, t } from "@/lib/i18n";
import { itemsOf, usePagedList } from "@/lib/usePagedList";

interface Message {
  id: string;
  type: "contact" | "newsletter";
  name?: string;
  email: string;
  phone?: string;
  subject?: string;
  message?: string;
  handled: boolean;
  createdAt: string;
}

export function MessagesPanel() {
  const { addToast } = useToast();
  const [type, setType] = useState<"contact" | "newsletter">("contact");
  const [handled, setHandled] = useState("false");
  const list = usePagedList<Message>("/website/messages", { filters: { type, handled: type === "contact" ? handled : "" } });
  const [open, setOpen] = useState<Message | null>(null);
  const [toDelete, setToDelete] = useState<Message | null>(null);
  const can = (a: string) => authService.can("WEBSITE", a);

  const mark = async (m: Message, value: boolean) => {
    try {
      await api.patch(`/website/messages/${m.id}`, { handled: value });
      addToast(value ? t("website.markedHandled") : t("website.markedOpen"), "success");
      setOpen(null);
      list.reload();
    } catch (e) {
      addToast(apiError(e), "error");
    }
  };
  const remove = async () => {
    if (!toDelete) return;
    try {
      await api.delete(`/website/messages/${toDelete.id}`);
      setToDelete(null);
      setOpen(null);
      list.reload();
    } catch (e) {
      addToast(apiError(e), "error");
    }
  };
  /** All newsletter addresses as a CSV file, for the mailing tool EPR uses. */
  const exportList = async () => {
    const r = await api.get("/website/messages", { params: { type: "newsletter", limit: 2000 } });
    const rows = itemsOf<Message>(r.data).map((m) => `${m.email},${m.createdAt.slice(0, 10)}`);
    const blob = new Blob([`email,signed_up\n${rows.join("\n")}\n`], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "newsletter-subscribers.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const cols = type === "contact" ? 5 : 3;
  return (
    <>
      <Panel flush>
        <Toolbar>
          <Segmented
            label={t("website.messages")}
            value={type}
            onChange={setType}
            items={[
              { value: "contact", label: t("website.contactMessages") },
              { value: "newsletter", label: t("website.newsletterSignups") },
            ]}
          />
          {type === "contact" && (
            <Select aria-label={t("website.status")} value={handled} onChange={(e) => setHandled(e.target.value)} className="md:w-44">
              <option value="false">{t("website.toAnswer")}</option>
              <option value="true">{t("website.handled")}</option>
              <option value="">{t("website.allMessages")}</option>
            </Select>
          )}
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("website.searchMessages")} className="md:w-72" />
          {type === "newsletter" && (
            <Button className="md:ml-auto" variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportList}>
              {t("website.downloadList")}
            </Button>
          )}
        </Toolbar>
        <Table phoneHide={type === "contact" ? [1, 3] : [1]} label={t("website.messages")}>
          <THead>
            <Th>{t("website.received")}</Th>
            <Th>{type === "contact" ? t("website.from") : t("website.email")}</Th>
            {type === "contact" && <Th>{t("website.subject")}</Th>}
            {type === "contact" && <Th>{t("website.status")}</Th>}
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={cols} loading />
            ) : !list.items.length ? (
              <TableState colSpan={cols} empty={list.query ? t("common.noResults") : <EmptyState icon={<Inbox />} title={type === "contact" ? t("website.noMessages") : t("website.noSignups")} />} />
            ) : (
              list.items.map((m) => (
                <Tr key={m.id} onClick={type === "contact" ? () => setOpen(m) : undefined}>
                  <Td className="whitespace-nowrap text-ink-2">{fmtDate(m.createdAt)}</Td>
                  <Td>
                    {m.name && <div className="font-medium">{m.name}</div>}
                    <div className={m.name ? "text-sm text-ink-2" : ""}>{m.email}</div>
                  </Td>
                  {type === "contact" && (
                    <Td>
                      <div className="font-medium">{m.subject || t("website.noSubject")}</div>
                      <div className="line-clamp-1 max-w-md text-sm text-ink-2">{m.message}</div>
                    </Td>
                  )}
                  {type === "contact" && <Td><Badge tone={m.handled ? "ok" : "warn"}>{m.handled ? t("website.handled") : t("website.toAnswer")}</Badge></Td>}
                  <Td><RowActions onDelete={can("DELETE") ? () => setToDelete(m) : undefined} /></Td>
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
        title={open?.subject || t("website.noSubject")}
        description={open && t("website.receivedOn", { 0: fmtDate(open.createdAt) })}
        footer={
          open && (
            <>
              {can("UPDATE") && (
                <Button variant="secondary" onClick={() => mark(open, !open.handled)}>
                  {open.handled ? t("website.markOpen") : t("website.markHandled")}
                </Button>
              )}
              <ButtonLink href={`mailto:${open.email}?subject=${encodeURIComponent("Re: " + (open.subject ?? ""))}`} icon={<Mail className="h-4 w-4" />}>
                {t("website.replyByEmail")}
              </ButtonLink>
            </>
          )
        }
      >
        {open && (
          <div className="flex flex-col gap-5">
            <DetailList items={[{ label: t("website.from"), value: open.name }, { label: t("website.email"), value: open.email }, { label: t("website.phone"), value: open.phone || "—" }]} />
            <p className="whitespace-pre-wrap text-base leading-relaxed text-ink">{open.message}</p>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={!!toDelete}
        title={t("website.deleteMessageTitle")}
        message={t("website.deleteMessageText")}
        confirmLabel={t("website.delete")}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
