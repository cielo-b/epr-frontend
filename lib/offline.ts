"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";

/**
 * Work that keeps going without a connection.
 *
 * A record saved while offline goes into an outbox on this phone (IndexedDB) and is sent when the
 * connection comes back. Every record carries a key made on the phone (clientRef): if the phone
 * sends it twice (the answer was lost), the server keeps one copy. Until it is sent, the record
 * shows a temporary number (TMP-…); the server gives the real member, receipt or certificate number.
 */

export type OutboxKind = "member" | "household" | "gift" | "sacrament";

export interface OutboxItem {
  id: string;
  kind: OutboxKind;
  url: string;
  body: Record<string, any>;
  /** What the person will recognise: a name and an amount, for example. */
  label: string;
  tempNumber: string;
  userId: string;
  createdAt: number;
  status: "waiting" | "failed";
  error?: string;
}

export interface SentItem {
  tempNumber: string;
  number: string;
  label: string;
  kind: OutboxKind;
  at: number;
}

const DB = "epr-offline";
const STORE = "outbox";
const SENT_KEY = "epr-offline-sent";
const EVENT = "epr-outbox";

export function newRef() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export const tempNumberOf = (ref: string) => `TMP-${ref.replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase()}`;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const changed = () => typeof window !== "undefined" && window.dispatchEvent(new Event(EVENT));

export async function outboxItems(): Promise<OutboxItem[]> {
  if (typeof indexedDB === "undefined") return [];
  const all = await tx<OutboxItem[]>("readonly", (s) => s.getAll() as IDBRequest<OutboxItem[]>);
  const me = authService.getUser()?.id;
  return all.filter((i) => i.userId === me).sort((a, b) => a.createdAt - b.createdAt);
}

async function put(item: OutboxItem) {
  await tx("readwrite", (s) => s.put(item));
  changed();
}

export async function removeItem(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  changed();
}

export function sentItems(): SentItem[] {
  try {
    return JSON.parse(localStorage.getItem(SENT_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function remember(s: SentItem) {
  localStorage.setItem(SENT_KEY, JSON.stringify([s, ...sentItems()].slice(0, 30)));
}

const isNetworkError = (err: any) => !err?.response;
const numberOf = (kind: OutboxKind, data: any): string =>
  kind === "member" ? data.membershipNumber : kind === "household" ? data.code : kind === "gift" ? data.receiptNumber : data.certificateNumber;

/**
 * Saves now when there is a connection, else keeps it on the phone.
 * Errors the server gives (a missing field, say) are thrown as usual so the form can show them.
 */
export async function submit(kind: OutboxKind, url: string, body: Record<string, any>, label: string) {
  const clientRef = body.clientRef ?? newRef();
  const payload = { ...body, clientRef, source: "phone" };
  if (typeof navigator === "undefined" || navigator.onLine) {
    try {
      const res = await api.post(url, payload);
      return { saved: res.data, number: numberOf(kind, res.data) as string };
    } catch (err) {
      if (!isNetworkError(err)) throw err;
    }
  }
  const item: OutboxItem = {
    id: clientRef,
    kind,
    url,
    body: { ...payload, source: "offline" },
    label,
    tempNumber: tempNumberOf(clientRef),
    userId: authService.getUser()?.id ?? "",
    createdAt: Date.now(),
    status: "waiting",
  };
  await put(item);
  return { queued: item, number: item.tempNumber };
}

let syncing = false;

/** Sends waiting records in the order they were made (a household before its members). */
export async function sync(): Promise<{ sent: number; failed: number }> {
  if (syncing || typeof navigator === "undefined" || !navigator.onLine || !localStorage.getItem("token")) return { sent: 0, failed: 0 };
  syncing = true;
  changed();
  let sent = 0;
  let failed = 0;
  try {
    for (const item of await outboxItems()) {
      if (item.status === "failed") continue;
      try {
        const res = await api.post(item.url, item.body);
        await removeItem(item.id);
        remember({ tempNumber: item.tempNumber, number: numberOf(item.kind, res.data), label: item.label, kind: item.kind, at: Date.now() });
        sent++;
      } catch (err: any) {
        if (isNetworkError(err) || err.response.status >= 500 || err.response.status === 401 || err.response.status === 429) break;
        // The server refused it: keep it, say why, and let the person fix or remove it.
        await put({ ...item, status: "failed", error: apiError(err) });
        failed++;
      }
    }
  } finally {
    syncing = false;
    changed();
  }
  return { sent, failed };
}

export async function retry(id: string) {
  const item = (await outboxItems()).find((i) => i.id === id);
  if (item) await put({ ...item, status: "waiting", error: undefined });
  return sync();
}

/** The outbox, kept current, for status badges and the phone screen. */
export function useOutbox() {
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [sent, setSent] = useState<SentItem[]>([]);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => {
    outboxItems().then(setItems).catch(() => setItems([]));
    setSent(sentItems());
    setBusy(syncing);
  }, []);
  useEffect(() => {
    setOnline(navigator.onLine);
    refresh();
    const on = () => setOnline(navigator.onLine);
    window.addEventListener(EVENT, refresh);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, [refresh]);
  return {
    items,
    waiting: items.filter((i) => i.status === "waiting").length,
    failed: items.filter((i) => i.status === "failed").length,
    sent,
    online,
    busy,
    sync,
    retry,
    remove: removeItem,
  };
}

/** Sends the outbox when the connection returns, when the app comes back to the front, and every 30 seconds. */
export function useBackgroundSync() {
  useEffect(() => {
    const go = () => void sync().catch(() => undefined);
    go();
    window.addEventListener("online", go);
    const onShow = () => document.visibilityState === "visible" && go();
    document.addEventListener("visibilitychange", onShow);
    const timer = setInterval(go, 30_000);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => {
      window.removeEventListener("online", go);
      document.removeEventListener("visibilitychange", onShow);
      clearInterval(timer);
    };
  }, []);
}

/** GET that falls back to the last answer kept on this phone, so pickers still work offline. */
export async function cachedGet<T>(url: string, params?: Record<string, string | undefined>): Promise<T> {
  const key = `epr-cache:${url}?${new URLSearchParams(Object.entries(params ?? {}).filter(([, v]) => v) as [string, string][]).toString()}`;
  try {
    const res = await api.get(url, { params });
    try {
      localStorage.setItem(key, JSON.stringify(res.data));
    } catch {
      /* storage full: carry on without keeping it */
    }
    return res.data as T;
  } catch (err) {
    const kept = localStorage.getItem(key);
    if (isNetworkError(err) && kept) return JSON.parse(kept) as T;
    throw err;
  }
}

/** The browser's install prompt, when it offers one (Android Chrome). */
export function useInstallPrompt() {
  const [prompt, setPrompt] = useState<any>(null);
  useEffect(() => {
    const keep = (e: Event) => {
      e.preventDefault();
      setPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);
  return prompt
    ? async () => {
        await prompt.prompt();
        setPrompt(null);
      }
    : null;
}
