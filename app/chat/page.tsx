"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { ArrowLeft, Download, FileText, MessageSquare, Paperclip, Pencil, Plus, Send, Settings2, Trash2, UserMinus, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { Avatar, Button, ConfirmDialog, EmptyState, Field, IconButton, Input, Modal, SearchInput, cn } from "@/components/ui";
import api, { API_URL } from "@/lib/api";
import { authService } from "@/lib/auth";
import { fmtDate, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

type Person = { id: string; firstName: string; lastName: string; avatarUrl?: string };

type Message = {
  id: string;
  content: string;
  sender: Person;
  createdAt: string;
  updatedAt?: string;
  attachmentUrl?: string;
  /** Signed, expiring link to the attachment, from the API. */
  attachmentLink?: string | null;
  attachmentType?: string;
  isDeleted?: boolean;
  conversation?: { id: string };
};

type Conversation = {
  id: string;
  name?: string;
  isGroup: boolean;
  participants: { user: Person }[];
  messages: Message[];
  updatedAt: string;
};

/** Uploaded files are served next to the API, not under /api. */
const fileUrl = (path = "") => (path.startsWith("http") ? path : `${API_URL.replace(/\/api\/?$/, "")}${path && !path.startsWith("/") ? "/" : ""}${path}`);
const fullName = (p: Person) => `${p.firstName} ${p.lastName}`;
const time = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();

/** A list of people to tick, with a search box. */
function PeoplePicker({ people, selected, onToggle }: { people: Person[]; selected: string[]; onToggle: (id: string) => void }) {
  const [q, setQ] = useState("");
  const shown = people.filter((p) => fullName(p).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="flex flex-col gap-3">
      <SearchInput value={q} onChange={setQ} placeholder={t("chat.searchPeople")} />
      <ul className="scrollbar-thin max-h-72 divide-y divide-line-soft overflow-y-auto rounded-panel border border-line">
        {!shown.length ? (
          <li className="px-4 py-6 text-center text-base text-ink-2">{people.length ? t("common.noResults") : t("chat.thereIsNobodyElseToAdd")}</li>
        ) : (
          shown.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-paper">
                <input type="checkbox" className="h-4 w-4 accent-brand" checked={selected.includes(p.id)} onChange={() => onToggle(p.id)} />
                <Avatar name={fullName(p)} src={p.avatarUrl ? fileUrl(p.avatarUrl) : undefined} size="sm" />
                <span className="text-base text-ink">{fullName(p)}</span>
              </label>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export default function ChatPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [socket, setSocket] = useState<Socket | null>(null);
  const [sending, setSending] = useState(false);

  const [picker, setPicker] = useState<null | "new" | "add">(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [toDelete, setToDelete] = useState<{ kind: "message" | "conversation"; id: string } | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadConversations = () => api.get("/chat/conversations").then((r) => setConversations(r.data)).catch(() => undefined);

  // One connection for the whole page; the open conversation is read through a ref.
  useEffect(() => {
    if (!user) return;
    loadConversations();
    const s = io(`${fileUrl()}/chat`, { auth: { token: authService.getToken() }, transports: ["websocket"] });
    s.on("newMessage", (m: Message) => {
      if (m.conversation?.id === activeRef.current) setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      loadConversations();
    });
    s.on("messageUpdated", (m: Message) => setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x))));
    s.on("messageDeleted", ({ messageId }: { messageId: string }) => {
      setMessages((prev) => prev.map((x) => (x.id === messageId ? { ...x, isDeleted: true } : x)));
      loadConversations();
    });
    s.on("conversationUpdated", (c: Conversation) => setConversations((prev) => prev.map((x) => (x.id === c.id ? { ...x, ...c } : x))));
    const gone = (conversationId: string, message: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeRef.current === conversationId) {
        setActiveId(null);
        addToast(message, "info");
      }
    };
    s.on("participantRemoved", ({ conversationId, userId }: { conversationId: string; userId: string }) => {
      if (userId === user.id) gone(conversationId, t("chat.youWereRemovedFromThisConversation"));
      else loadConversations();
    });
    s.on("conversationDeleted", ({ conversationId }: { conversationId: string }) => gone(conversationId, t("chat.thisConversationWasDeleted")));
    setSocket(s);
    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    activeRef.current = activeId;
    setEditingId(null);
    setDraft("");
    if (!activeId) return;
    socket?.emit("joinConversation", activeId);
    api.get(`/chat/conversations/${activeId}/messages`).then((r) => setMessages(r.data)).catch(() => setMessages([]));
  }, [activeId, socket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const nameOf = (c: Conversation) => {
    if (c.name) return c.name;
    const others = c.participants.filter((p) => p.user.id !== user?.id);
    if (!others.length) return t("chat.justYou");
    return others.length === 1 ? fullName(others[0].user) : others.map((p) => p.user.firstName).join(", ");
  };

  const shown = useMemo(
    () => conversations.filter((c) => nameOf(c).toLowerCase().includes(filter.trim().toLowerCase())),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversations, filter, user],
  );
  const active = conversations.find((c) => c.id === activeId);

  const send = async (e?: React.FormEvent, attachment?: { url: string; type: string }) => {
    e?.preventDefault();
    if (!activeId) return;
    const content = draft.trim();
    if (editingId) {
      if (!content) return;
      try {
        await api.patch(`/chat/messages/${editingId}`, { content });
        setEditingId(null);
        setDraft("");
      } catch {
        addToast(t("chat.theMessageCouldNotBeChanged"), "error");
      }
      return;
    }
    if (!content && !attachment) return;
    setSending(true);
    try {
      const res = await api.post("/chat/messages", { conversationId: activeId, content, attachmentUrl: attachment?.url, attachmentType: attachment?.type });
      setDraft("");
      if (res.data?.id) setMessages((prev) => (prev.some((x) => x.id === res.data.id) ? prev : [...prev, res.data]));
      loadConversations();
    } catch {
      addToast(t("chat.theMessageCouldNotBeSent"), "error");
    } finally {
      setSending(false);
    }
  };

  const upload = async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    try {
      const res = await api.post("/chat/upload", body, { headers: { "Content-Type": "multipart/form-data" } });
      await send(undefined, { url: res.data.url, type: res.data.type });
    } catch {
      addToast(t("chat.theFileCouldNotBeSent"), "error");
    }
  };

  const openPicker = async (kind: "new" | "add") => {
    try {
      const res = await api.get("/users/directory");
      const taken = kind === "add" && active ? active.participants.map((p) => p.user.id) : [user?.id];
      setPeople((res.data as Person[]).filter((p) => !taken.includes(p.id)));
      setSelected([]);
      setPicker(kind);
    } catch {
      addToast(t("chat.theListOfPeopleCouldNot"), "error");
    }
  };

  const confirmPicker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected.length) return;
    try {
      if (picker === "new") {
        const group = selected.length > 1;
        const res = await api.post("/chat/conversations", { participantIds: selected, isGroup: group, name: group ? t("chat.newGroup") : undefined });
        setConversations((prev) => [res.data, ...prev.filter((c) => c.id !== res.data.id)]);
        setActiveId(res.data.id);
      } else if (activeId) {
        await api.post(`/chat/conversations/${activeId}/participants`, { userIds: selected });
        addToast(t("chat.peopleAdded"), "success");
        loadConversations();
      }
      setPicker(null);
    } catch {
      addToast(picker === "new" ? t("chat.theConversationCouldNotBeStarted") : t("chat.peopleCouldNotBeAdded"), "error");
    }
  };

  const renameGroup = async () => {
    if (!activeId || !groupName.trim()) return;
    try {
      await api.patch(`/chat/conversations/${activeId}`, { name: groupName.trim() });
      loadConversations();
      addToast(t("chat.groupRenamed"), "success");
    } catch {
      addToast(t("chat.theGroupNameCouldNotBe"), "error");
    }
  };

  const removeMember = async (userId: string) => {
    if (!activeId) return;
    try {
      await api.delete(`/chat/conversations/${activeId}/participants/${userId}`);
      addToast(t("chat.personRemovedFromTheGroup"), "success");
      loadConversations();
    } catch {
      addToast(t("chat.thePersonCouldNotBeRemoved"), "error");
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      if (toDelete.kind === "message") {
        await api.delete(`/chat/messages/${toDelete.id}`);
        setMessages((prev) => prev.map((x) => (x.id === toDelete.id ? { ...x, isDeleted: true } : x)));
        addToast(t("chat.messageDeleted"), "success");
      } else {
        await api.delete(`/chat/conversations/${toDelete.id}`);
        setConversations((prev) => prev.filter((c) => c.id !== toDelete.id));
        setActiveId(null);
        setGroupOpen(false);
        addToast(t("chat.conversationDeleted"), "success");
      }
    } catch {
      addToast(toDelete.kind === "message" ? t("chat.theMessageCouldNotBeDeleted") : t("chat.theConversationCouldNotBeDeleted"), "error");
    } finally {
      setToDelete(null);
    }
  };

  if (!user) return null;

  return (
    <AppShell
      title={t("chat.messages")}
      actions={
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => openPicker("new")}>
          {t("chat.newConversation")}
        </Button>
      }
    >
      <div className="flex h-[calc(100dvh-11rem)] min-h-[28rem] overflow-hidden rounded-panel border border-line bg-surface">
        {/* Conversations */}
        <aside className={cn("w-full flex-col border-r border-line md:flex md:w-80", activeId ? "hidden" : "flex")}>
          <div className="border-b border-line p-3">
            <SearchInput value={filter} onChange={setFilter} placeholder={t("chat.searchConversations")} />
          </div>
          <ul className="scrollbar-thin flex-1 overflow-y-auto">
            {!shown.length ? (
              <li className="px-4 py-10 text-center text-base text-ink-2">{filter ? t("common.noResults") : t("chat.noConversationsYet")}</li>
            ) : (
              shown.map((c) => {
                const last = c.messages?.[c.messages.length - 1];
                const on = c.id === activeId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(c.id)}
                      aria-current={on || undefined}
                      className={cn(
                        "flex w-full items-start gap-3 border-l-2 px-4 py-3 text-left transition-colors",
                        on ? "border-l-brand bg-brand-tint" : "border-l-transparent hover:bg-paper",
                      )}
                    >
                      <Avatar name={nameOf(c)} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-medium text-ink">{nameOf(c)}</span>
                          {last && <span className="shrink-0 text-sm text-ink-3">{sameDay(last.createdAt, new Date().toISOString()) ? time(last.createdAt) : fmtDate(last.createdAt)}</span>}
                        </span>
                        <span className="block truncate text-sm text-ink-2">
                          {last ? (last.isDeleted ? t("chat.thisMessageWasDeleted") : last.content || t("chat.attachment")) : t("chat.noMessagesYet")}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </aside>

        {/* Open conversation */}
        <section className={cn("min-w-0 flex-1 flex-col", activeId ? "flex" : "hidden md:flex")}>
          {!active ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare />}
                title={t("chat.messages3")}
                description={t("chat.chooseAConversationOrStartA")}
                action={<Button icon={<Plus className="h-4 w-4" />} onClick={() => openPicker("new")}>{t("chat.startAConversation")}</Button>}
              />
            </div>
          ) : (
            <>
              <header className="flex h-16 items-center gap-3 border-b border-line px-4">
                <IconButton label={t("chat.backToConversations")} className="md:hidden" onClick={() => setActiveId(null)}>
                  <ArrowLeft className="h-4 w-4" />
                </IconButton>
                <Avatar name={nameOf(active)} size="md" />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-medium text-ink">{nameOf(active)}</h2>
                  {active.isGroup && <p className="text-sm text-ink-2">{t("chat.members", { 0: active.participants.length })}</p>}
                </div>
                {active.isGroup ? (
                  <IconButton
                    label={t("chat.groupSettings")}
                    onClick={() => {
                      setGroupName(active.name ?? "");
                      setGroupOpen(true);
                    }}
                  >
                    <Settings2 className="h-4 w-4" />
                  </IconButton>
                ) : (
                  <IconButton label={t("chat.deleteConversation")} tone="danger" onClick={() => setToDelete({ kind: "conversation", id: active.id })}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                )}
              </header>

              <div className="scrollbar-thin flex-1 overflow-y-auto bg-paper/60 px-4 py-5">
                <ol className="flex flex-col gap-1.5">
                  {messages.map((m, i) => {
                    const mine = m.sender?.id === user.id;
                    const prev = messages[i - 1];
                    const newDay = !prev || !sameDay(prev.createdAt, m.createdAt);
                    const firstOfRun = newDay || prev.sender?.id !== m.sender?.id;
                    const url = m.attachmentLink ? fileUrl(m.attachmentLink) : "";
                    return (
                      <li key={m.id} className="flex flex-col">
                        {newDay && <div className="my-3 text-center text-sm text-ink-3">{fmtDate(m.createdAt)}</div>}
                        <div className={cn("group flex items-end gap-2", mine && "flex-row-reverse", firstOfRun && i > 0 && "mt-2")}>
                          <div className="w-7 shrink-0">{firstOfRun && !mine && <Avatar name={fullName(m.sender)} size="sm" />}</div>
                          <div className={cn("flex max-w-[78%] flex-col md:max-w-[62%]", mine ? "items-end" : "items-start")}>
                            {firstOfRun && !mine && active.isGroup && <span className="mb-0.5 px-1 text-sm text-ink-2">{m.sender.firstName}</span>}
                            <div
                              className={cn(
                                "rounded-panel px-3 py-2 text-base",
                                m.isDeleted ? "border border-line bg-surface italic text-ink-3" : mine ? "bg-brand text-on-brand" : "border border-line bg-surface text-ink",
                              )}
                            >
                              {m.isDeleted ? (
                                t("chat.thisMessageWasDeleted")
                              ) : (
                                <>
                                  {url &&
                                    (m.attachmentType?.startsWith("image/") ? (
                                      <button type="button" onClick={() => setViewer(url)} className="mb-1 block">
                                        <img src={url} alt={t("chat.fullSize")} className="max-h-56 rounded-control object-cover" />
                                      </button>
                                    ) : m.attachmentType?.startsWith("video/") ? (
                                      <video src={url} controls className="mb-1 max-h-64 w-full rounded-control bg-ink" />
                                    ) : (
                                      <a href={url} download className={cn("mb-1 flex items-center gap-2 underline-offset-2 hover:underline", mine ? "text-on-brand" : "text-brand")}>
                                        <FileText className="h-4 w-4" aria-hidden />
                                        {t("chat.downloadFile")}
                                      </a>
                                    ))}
                                  {m.content && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
                                </>
                              )}
                            </div>
                            <span className="mt-0.5 px-1 text-sm text-ink-3">
                              {time(m.createdAt)}
                              {m.updatedAt && m.updatedAt !== m.createdAt && !m.isDeleted && `, ${t("chat.edited")}`}
                            </span>
                          </div>
                          {mine && !m.isDeleted && (
                            <div className="flex gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                              {m.content && (
                                <IconButton
                                  label={t("common.edit2")}
                                  size="sm"
                                  onClick={() => {
                                    setEditingId(m.id);
                                    setDraft(m.content);
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </IconButton>
                              )}
                              <IconButton label={t("common.delete")} size="sm" tone="danger" onClick={() => setToDelete({ kind: "message", id: m.id })}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </IconButton>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div ref={endRef} />
              </div>

              <form onSubmit={send} className="border-t border-line p-3">
                {editingId && (
                  <div className="mb-2 flex items-center justify-between px-1 text-sm text-ink-2">
                    <span>{t("chat.editingMessage")}</span>
                    <button
                      type="button"
                      className="text-brand hover:underline"
                      onClick={() => {
                        setEditingId(null);
                        setDraft("");
                      }}
                    >
                      {t("common.cancel")}
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInput}
                    type="file"
                    className="hidden"
                    aria-label={t("chat.attachFile")}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) upload(f);
                    }}
                  />
                  {!editingId && (
                    <IconButton label={t("chat.attachFile")} onClick={() => fileInput.current?.click()}>
                      <Paperclip className="h-4 w-4" />
                    </IconButton>
                  )}
                  <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("chat.writeAMessage")} aria-label={t("chat.writeAMessage")} className="flex-1" autoComplete="off" />
                  <Button type="submit" disabled={!draft.trim()} loading={sending} icon={editingId ? <Pencil className="h-4 w-4" /> : <Send className="h-4 w-4" />}>
                    {editingId ? t("common.save") : t("chat.send")}
                  </Button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      <Modal
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker === "add" ? t("chat.addPeople2") : t("chat.newMessage")}
        description={picker === "new" ? t("chat.chooseWhoToWriteTo") : undefined}
        onSubmit={confirmPicker}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPicker(null)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={!selected.length}>
              {picker === "add" ? t("chat.addPeople2") : selected.length > 1 ? t("chat.createGroup") : t("chat.startConversation")}
            </Button>
          </>
        }
      >
        <PeoplePicker people={people} selected={selected} onToggle={(id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))} />
      </Modal>

      <Modal
        open={groupOpen && !!active}
        onClose={() => setGroupOpen(false)}
        title={t("chat.groupSettings")}
        footer={
          <>
            <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => active && setToDelete({ kind: "conversation", id: active.id })} className="mr-auto">
              {t("chat.deleteGroup")}
            </Button>
            <Button variant="secondary" onClick={() => setGroupOpen(false)}>{t("common.close")}</Button>
          </>
        }
      >
        {active && (
          <div className="flex flex-col gap-5">
            <div className="flex items-end gap-2">
              <Field label={t("chat.groupName")} className="flex-1">
                <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} />
              </Field>
              <Button variant="secondary" onClick={renameGroup} disabled={!groupName.trim() || groupName.trim() === active.name}>{t("chat.save")}</Button>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-ink-2">{t("chat.members", { 0: active.participants.length })}</span>
                <Button variant="ghost" size="sm" icon={<UserPlus className="h-4 w-4" />} onClick={() => openPicker("add")}>{t("chat.addPeople")}</Button>
              </div>
              <ul className="divide-y divide-line-soft rounded-panel border border-line">
                {active.participants.map((p) => (
                  <li key={p.user.id} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar name={fullName(p.user)} size="sm" />
                    <span className="flex-1 text-base">{fullName(p.user)}{p.user.id === user.id && <span className="text-ink-3"> ({t("chat.you")})</span>}</span>
                    {p.user.id !== user.id && (
                      <IconButton label={t("chat.removeFromGroup")} size="sm" tone="danger" onClick={() => removeMember(p.user.id)}>
                        <UserMinus className="h-4 w-4" />
                      </IconButton>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("chat.confirmDeletion")}
        message={toDelete?.kind === "message" ? t("chat.deleteThisMessageThisCannotBe") : t("chat.deleteThisConversationAndAllIts")}
        confirmLabel={t("common.delete")}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />

      <Modal
        open={!!viewer}
        onClose={() => setViewer(null)}
        title={t("chat.fullSize")}
        size="lg"
        footer={
          viewer && (
            <a href={viewer} download className="inline-flex items-center gap-2 text-base text-brand hover:underline">
              <Download className="h-4 w-4" aria-hidden />
              {t("chat.downloadFile")}
            </a>
          )
        }
      >
        {viewer && <img src={viewer} alt={t("chat.fullSize")} className="mx-auto max-h-[70vh] rounded-control object-contain" />}
      </Modal>
    </AppShell>
  );
}
