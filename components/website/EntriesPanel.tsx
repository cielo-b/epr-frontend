"use client";

import { useState } from "react";
import { ExternalLink, FileText, Plus } from "lucide-react";
import { RowActions } from "@/components/DataTransfer";
import { attachmentUrl } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, ConfirmDialog, EmptyState, IconButton, Pagination, Panel, SearchInput, Select, TBody, THead, Table, TableState, Td, Th, Toolbar, Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { fmtDate, t } from "@/lib/i18n";
import { usePagedList } from "@/lib/usePagedList";
import { EntryForm } from "./EntryForm";
import { KINDS, LANGS, SITE_URL, sitePath, textOf, type Kind, type WebEntry } from "./shared";

function status(e: WebEntry): { label: string; tone: "ok" | "warn" | "brand" } {
  if (!e.published) return { label: t("website.draft"), tone: "warn" };
  if (e.publishedAt && new Date(e.publishedAt) > new Date()) return { label: t("website.scheduled"), tone: "brand" };
  return { label: t("website.published"), tone: "ok" };
}

export function EntriesPanel() {
  const { addToast } = useToast();
  const [kind, setKind] = useState<Kind>("news");
  const [published, setPublished] = useState("");
  const list = usePagedList<WebEntry>("/website/entries", { filters: { kind, published } });
  const [editing, setEditing] = useState<WebEntry | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<WebEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const can = (a: string) => authService.can("WEBSITE", a);

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/website/entries/${toDelete.id}`);
      addToast(t("website.deleted"), "success");
      setToDelete(null);
      list.reload();
    } catch (e) {
      addToast(apiError(e), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Panel flush>
        <Toolbar>
          <Select aria-label={t("website.whatIsIt")} value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="md:w-56">
            {KINDS.map((k) => <option key={k} value={k}>{t(`website.kindPlural_${k}`)}</option>)}
          </Select>
          <Select aria-label={t("website.status")} value={published} onChange={(e) => setPublished(e.target.value)} className="md:w-44">
            <option value="">{t("website.anyStatus")}</option>
            <option value="true">{t("website.published")}</option>
            <option value="false">{t("website.draft")}</option>
          </Select>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("website.searchByTitle")} className="md:w-72" />
          {can("CREATE") && (
            <Button className="md:ml-auto" icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {t("website.newKind", { 0: t(`website.kind_${kind}`) })}
            </Button>
          )}
        </Toolbar>
        <Table phoneHide={[1, 3, 5]} label={t(`website.kindPlural_${kind}`)}>
          <THead>
            <Th className="w-24"><span className="sr-only">{t("website.mainPicture")}</span></Th>
            <Th>{t("website.title")}</Th>
            <Th>{t("website.languages")}</Th>
            <Th>{t("website.status")}</Th>
            <Th>{kind === "news" ? t("website.publicationDate") : t("website.position")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={6} loading />
            ) : !list.items.length ? (
              <TableState
                colSpan={6}
                empty={
                  list.query ? t("common.noResults") : (
                    <EmptyState
                      icon={<FileText />}
                      title={t("website.nothingYet", { 0: t(`website.kindPlural_${kind}`).toLowerCase() })}
                      description={t(`website.kindHelp_${kind}`)}
                      action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("website.newKind", { 0: t(`website.kind_${kind}`) })}</Button>}
                    />
                  )
                }
              />
            ) : (
              list.items.map((e) => {
                const s = status(e);
                const path = sitePath(e.kind, e.slug);
                return (
                  <Tr key={e.id} onClick={can("UPDATE") ? () => { setEditing(e); setFormOpen(true); } : undefined}>
                    <Td>
                      <div className="h-12 w-20 overflow-hidden rounded border border-line bg-paper">
                        {e.imageUrl && <img src={attachmentUrl(e.imageUrl)} alt="" className="h-full w-full object-cover" />}
                      </div>
                    </Td>
                    <Td>
                      <div className="font-medium">{textOf(e.title)}</div>
                      {path && <div className="text-sm text-ink-3">{path}</div>}
                    </Td>
                    <Td>
                      <div className="flex gap-1">
                        {LANGS.map((l) => (
                          <Badge key={l} tone={e.title?.[l] ? "brand" : "neutral"} className={e.title?.[l] ? "" : "line-through opacity-60"}>
                            {l.toUpperCase()}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td><Badge tone={s.tone}>{s.label}</Badge></Td>
                    <Td className="text-ink-2">{kind === "news" ? (e.publishedAt ? fmtDate(e.publishedAt) : "—") : e.sortOrder}</Td>
                    <Td>
                      <div className="flex items-center justify-end gap-1">
                        {path && e.published && (
                          <a href={`${SITE_URL}${path}`} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()}>
                            <IconButton label={t("website.viewOnSite")} size="sm"><ExternalLink className="h-4 w-4" /></IconButton>
                          </a>
                        )}
                        <RowActions
                          onEdit={can("UPDATE") ? () => { setEditing(e); setFormOpen(true); } : undefined}
                          onDelete={can("DELETE") ? () => setToDelete(e) : undefined}
                        />
                      </div>
                    </Td>
                  </Tr>
                );
              })
            )}
          </TBody>
        </Table>
        <Pagination {...list.pager} />
      </Panel>

      <EntryForm
        open={formOpen}
        entry={editing}
        kind={kind}
        onClose={() => setFormOpen(false)}
        onSaved={() => { setFormOpen(false); list.reload(); }}
      />
      <ConfirmDialog
        open={!!toDelete}
        title={t("website.deleteTitle")}
        message={t("website.deleteMessage", { 0: textOf(toDelete?.title) })}
        confirmLabel={t("website.delete")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
