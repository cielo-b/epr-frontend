"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Download, File, FileText, Folder, FolderPlus, Image as ImageIcon, Pencil, Share2, Trash2, Upload, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ShareDialog } from "@/components/documents/ShareDialog";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, ConfirmDialog, EmptyState, Field, IconButton, Input, Modal, Panel, SearchInput, TBody, THead, Table, TableState, Tabs, Td, Th, Toolbar, Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { fmtDate, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

type Item = {
  id: string;
  kind: "folder" | "file";
  name: string;
  size: number;
  mimeType?: string | null;
  ownerId: string;
  ownerName: string;
  updatedAt: string;
  shareCount?: number;
  myRole: "owner" | "edit" | "view";
};
type Listing = { folder: { id: string; name: string; ownerId: string; myRole: Item["myRole"] } | null; path: { id: string; name: string }[]; items: Item[] };

function fmtSize(n: number) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}
const iconOf = (it: Item) => (it.kind === "folder" ? Folder : it.mimeType?.startsWith("image/") ? ImageIcon : it.mimeType === "application/pdf" ? FileText : File);

/** Each person's documents, and what others shared with them. */
export default function DocumentsPage() {
  const user = useCurrentUser();
  const router = useRouter();
  const params = useSearchParams();
  const folderId = params.get("folder") ?? "";
  const { addToast } = useToast();
  const [view, setView] = useState<"mine" | "shared">(params.get("view") === "shared" ? "shared" : "mine");
  const [q, setQ] = useState("");
  const [data, setData] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(false);
  const [usage, setUsage] = useState<{ used: number; quota: number; maxFile: number } | null>(null);
  const [uploading, setUploading] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [naming, setNaming] = useState<{ item?: Item; name: string } | null>(null);
  const [sharing, setSharing] = useState<Item | null>(null);
  const [toDelete, setToDelete] = useState<Item | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    setLoading(true);
    const p = folderId ? { parentId: folderId } : { view, q: q || undefined };
    api
      .get<Listing>("/drive/items", { params: p })
      .then((r) => setData(r.data))
      .catch((err) => {
        addToast(apiError(err), "error");
        if (folderId) router.replace("/documents");
      })
      .finally(() => setLoading(false));
    api.get("/drive/usage").then((r) => setUsage(r.data)).catch(() => undefined);
  }, [folderId, view, q, addToast, router]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [user, load, q]);

  const open = (id?: string) => router.push(id ? `/documents?folder=${id}` : `/documents${view === "shared" ? "?view=shared" : ""}`);
  const canAdd = !folderId ? view === "mine" : data?.folder?.myRole !== "view";

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(list.length);
    let ok = 0;
    for (const f of list) {
      if (usage && f.size > usage.maxFile) {
        addToast(t("drive.tooBig", { 0: f.name, 1: fmtSize(usage.maxFile) }), "error");
        continue;
      }
      const body = new FormData();
      body.append("file", f);
      if (folderId) body.append("parentId", folderId);
      try {
        await api.post("/drive/files", body, { headers: { "Content-Type": "multipart/form-data" } });
        ok++;
      } catch (err) {
        addToast(`${f.name}: ${apiError(err)}`, "error");
      }
      setUploading((n) => n - 1);
    }
    setUploading(0);
    if (ok) addToast(t("drive.uploaded", { 0: ok }), "success");
    load();
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!naming) return;
    try {
      if (naming.item) await api.patch(`/drive/items/${naming.item.id}`, { name: naming.name });
      else await api.post("/drive/folders", { name: naming.name, parentId: folderId || null });
      setNaming(null);
      load();
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api.delete(`/drive/items/${toDelete.id}`);
      addToast(t("drive.deleted"), "success");
      setToDelete(null);
      load();
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  const download = (it: Item) => downloadFile(`/drive/items/${it.id}/download`, it.name).catch((err) => addToast(apiError(err), "error"));
  const preview = (it: Item) => downloadFile(`/drive/items/${it.id}/download?inline=1`, it.name, true).catch((err) => addToast(apiError(err), "error"));
  const previewable = (it: Item) => /^(application\/pdf|image\/|audio\/|video\/mp4|text\/plain)/.test(it.mimeType ?? "");

  if (!user) return null;
  const items = data?.items ?? [];
  const inShared = !folderId && view === "shared";

  return (
    <AppShell
      title={t("drive.title")}
      subtitle={usage ? t("drive.usage", { 0: fmtSize(usage.used), 1: fmtSize(usage.quota) }) : t("drive.subtitle")}
      actions={
        canAdd && (
          <>
            <Button variant="secondary" icon={<FolderPlus className="h-4 w-4" />} onClick={() => setNaming({ name: "" })}>{t("drive.newFolder")}</Button>
            <Button icon={<Upload className="h-4 w-4" />} loading={uploading > 0} onClick={() => fileInput.current?.click()}>{t("drive.upload")}</Button>
            <input
              ref={fileInput}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) upload(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )
      }
    >
      {!folderId && (
        <Tabs
          className="mb-4"
          value={view}
          onChange={(v) => {
            setView(v);
            setQ("");
            router.replace(v === "shared" ? "/documents?view=shared" : "/documents");
          }}
          items={[
            { value: "mine", label: t("drive.mine") },
            { value: "shared", label: t("drive.sharedWithMe") },
          ]}
        />
      )}

      <Panel flush>
        <div
          onDragOver={(e) => {
            if (!canAdd) return;
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            if (!canAdd) return;
            e.preventDefault();
            setDragging(false);
            upload(e.dataTransfer.files);
          }}
          className={dragging ? "outline outline-2 -outline-offset-2 outline-hill" : undefined}
        >
          <Toolbar>
            {folderId ? (
              <nav aria-label={t("drive.where")} className="flex min-w-0 flex-wrap items-center gap-1 text-ink-2">
                <button type="button" className="hover:text-ink hover:underline" onClick={() => open()}>
                  {data && data.folder?.ownerId !== user.id ? t("drive.sharedWithMe") : t("drive.mine")}
                </button>
                {data?.path.map((p, i) => (
                  <span key={p.id} className="flex items-center gap-1">
                    <ChevronRight className="h-4 w-4 text-ink-3" aria-hidden />
                    {i === data.path.length - 1 ? (
                      <span className="font-medium text-ink">{p.name}</span>
                    ) : (
                      <button type="button" className="hover:text-ink hover:underline" onClick={() => open(p.id)}>{p.name}</button>
                    )}
                  </span>
                ))}
              </nav>
            ) : (
              <SearchInput value={q} onChange={setQ} placeholder={t("drive.searchFiles")} className="md:w-72" />
            )}
          </Toolbar>
          <Table label={t("drive.title")}>
            <THead>
              <Th>{t("drive.name")}</Th>
              <Th>{inShared || (data?.folder && data.folder.ownerId !== user.id) ? t("drive.owner") : t("drive.sharing")}</Th>
              <Th>{t("drive.modified")}</Th>
              <Th align="right">{t("drive.size")}</Th>
              <Th><span className="sr-only">{t("common.actions")}</span></Th>
            </THead>
            <TBody>
              {loading && !data ? (
                <TableState colSpan={5} loading />
              ) : !items.length ? (
                <TableState
                  colSpan={5}
                  empty={
                    q ? (
                      t("common.noResults")
                    ) : (
                      <EmptyState
                        icon={inShared ? <Users /> : <Folder />}
                        title={inShared ? t("drive.nothingShared") : folderId ? t("drive.emptyFolder") : t("drive.empty")}
                        description={inShared ? t("drive.nothingSharedHint") : canAdd ? t("drive.emptyHint") : undefined}
                      />
                    )
                  }
                />
              ) : (
                items.map((it) => {
                  const Icon = iconOf(it);
                  const mine = it.myRole === "owner";
                  return (
                    <Tr key={it.id} onClick={() => (it.kind === "folder" ? open(it.id) : previewable(it) ? preview(it) : download(it))}>
                      <Td>
                        <div className="flex min-w-0 items-center gap-3">
                          <Icon className={`h-5 w-5 shrink-0 ${it.kind === "folder" ? "text-hill" : "text-ink-3"}`} aria-hidden />
                          <span className="truncate font-medium">{it.name}</span>
                        </div>
                      </Td>
                      <Td className="text-ink-2">
                        {it.ownerId !== user.id ? (
                          it.ownerName
                        ) : it.shareCount ? (
                          <Badge tone="brand">{t("drive.sharedCount", { 0: it.shareCount })}</Badge>
                        ) : (
                          <span className="text-ink-3">{t("drive.private")}</span>
                        )}
                      </Td>
                      <Td className="text-ink-2">{fmtDate(it.updatedAt)}</Td>
                      <Td align="right" className="tabular-nums text-ink-2">{it.kind === "folder" ? "—" : fmtSize(it.size)}</Td>
                      <Td>
                        <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                          {it.kind === "file" && (
                            <IconButton label={t("drive.download")} size="sm" onClick={() => download(it)}>
                              <Download className="h-4 w-4" />
                            </IconButton>
                          )}
                          {mine && (
                            <IconButton label={t("drive.share")} size="sm" onClick={() => setSharing(it)}>
                              <Share2 className="h-4 w-4" />
                            </IconButton>
                          )}
                          {it.myRole !== "view" && (
                            <IconButton label={t("drive.rename")} size="sm" onClick={() => setNaming({ item: it, name: it.name })}>
                              <Pencil className="h-4 w-4" />
                            </IconButton>
                          )}
                          {mine && (
                            <IconButton label={t("common.delete")} size="sm" tone="danger" onClick={() => setToDelete(it)}>
                              <Trash2 className="h-4 w-4" />
                            </IconButton>
                          )}
                        </div>
                      </Td>
                    </Tr>
                  );
                })
              )}
            </TBody>
          </Table>
          {canAdd && <p className="border-t border-line px-5 py-3 text-sm text-ink-3">{t("drive.dropHint")}</p>}
        </div>
      </Panel>

      <Modal
        open={!!naming}
        onClose={() => setNaming(null)}
        title={naming?.item ? t("drive.rename") : t("drive.newFolder")}
        onSubmit={saveName}
        footer={
          <>
            <Button variant="secondary" onClick={() => setNaming(null)}>{t("common.discard")}</Button>
            <Button type="submit">{naming?.item ? t("drive.save") : t("drive.create")}</Button>
          </>
        }
      >
        <Field label={t("drive.name")} required>
          <Input value={naming?.name ?? ""} onChange={(e) => setNaming((n) => (n ? { ...n, name: e.target.value } : n))} required maxLength={200} autoFocus />
        </Field>
      </Modal>

      <ShareDialog item={sharing} onClose={() => setSharing(null)} onChanged={load} />

      <ConfirmDialog
        open={!!toDelete}
        title={toDelete?.kind === "folder" ? t("drive.deleteFolder") : t("drive.deleteFile")}
        message={toDelete?.kind === "folder" ? t("drive.deleteFolderMessage", { 0: toDelete?.name ?? "" }) : t("drive.deleteFileMessage", { 0: toDelete?.name ?? "" })}
        confirmLabel={t("common.delete")}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
