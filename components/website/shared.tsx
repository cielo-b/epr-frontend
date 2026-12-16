"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { Button, IconButton, Tabs, cn } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import { attachmentUrl } from "@/components/AppShell";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { t } from "@/lib/i18n";

export type Lang = "en" | "fr" | "rw";
export type WebText = Partial<Record<Lang, string>>;
export const LANGS: Lang[] = ["en", "fr", "rw"];
export const KINDS = ["news", "page", "department", "presbytery", "business", "partner", "gallery", "slide"] as const;
export type Kind = (typeof KINDS)[number];

export interface WebEntry {
  id: string;
  kind: Kind;
  slug: string;
  title: WebText;
  summary: WebText;
  body: WebText;
  imageUrl?: string | null;
  images: string[];
  linkUrl?: string | null;
  section?: string | null;
  presbyteryId?: string | null;
  sortOrder: number;
  published: boolean;
  publishedAt?: string | null;
  updatedAt: string;
}

/** The first text that is filled in, English first. */
export const textOf = (x?: WebText, lang?: Lang) => (lang && x?.[lang]) || x?.en || x?.fr || x?.rw || "";

/** Address of the public website, for "view on the website" links. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:4002").replace(/\/$/, "");

/** Where an entry lives on the public site, or null when it has no page of its own. */
export function sitePath(kind: Kind, slug: string): string | null {
  const base: Partial<Record<Kind, string>> = { news: "news", page: "", department: "departments", presbytery: "presbyteries", business: "business", gallery: "gallery" };
  if (!(kind in base)) return null;
  return `/${[base[kind], slug].filter(Boolean).join("/")}`;
}

/** Tabs to switch the language being written. Shows a dot on a language that has no text yet. */
export function LangTabs({ value, onChange, filled }: { value: Lang; onChange: (l: Lang) => void; filled: Record<Lang, boolean> }) {
  return (
    <Tabs
      value={value}
      onChange={onChange}
      items={LANGS.map((l) => ({
        value: l,
        label: (
          <span className="inline-flex items-center gap-1.5">
            {t(`website.lang_${l}`)}
            {!filled[l] && <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-label={t("website.notWrittenYet")} />}
          </span>
        ),
      }))}
    />
  );
}

async function uploadFile(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  const r = await api.post<{ url: string }>("/website/uploads", body, { headers: { "Content-Type": "multipart/form-data" } });
  return r.data.url;
}

/** One picture: shows it, lets you upload another or remove it. */
export function ImageField({ value, onChange, accept = "image/jpeg,image/png,image/webp" }: { value?: string | null; onChange: (url: string) => void; accept?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { addToast } = useToast();
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadFile(file));
    } catch (e) {
      addToast(apiError(e), "error");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="flex items-center gap-4">
      <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-paper">
        {value ? (
          value.endsWith(".pdf") ? <span className="text-sm text-ink-2">PDF</span> : <img src={attachmentUrl(value)} alt="" className="h-full w-full object-cover" />
        ) : (
          <ImagePlus className="h-6 w-6 text-ink-3" aria-hidden />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <Button variant="secondary" size="sm" icon={<Upload className="h-4 w-4" />} loading={busy} onClick={() => input.current?.click()}>
          {value ? t("website.replacePicture") : t("website.uploadPicture")}
        </Button>
        {value && (
          <Button variant="ghost" size="sm" onClick={() => onChange("")}>
            {t("website.removePicture")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Several pictures (gallery albums, news photos). */
export function ImagesField({ value, onChange }: { value: string[]; onChange: (urls: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { addToast } = useToast();
  const pick = async (files?: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files)) urls.push(await uploadFile(f));
      onChange([...value, ...urls]);
    } catch (e) {
      addToast(apiError(e), "error");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="flex flex-col gap-3">
      {value.length > 0 && (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {value.map((url, i) => (
            <li key={url + i} className="group relative aspect-square overflow-hidden rounded-md border border-line bg-paper">
              <img src={attachmentUrl(url)} alt="" className="h-full w-full object-cover" />
              <IconButton
                label={t("website.removePicture")}
                tone="danger"
                size="sm"
                className={cn("absolute right-1 top-1 bg-surface/90 opacity-0 group-hover:opacity-100 focus:opacity-100")}
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <div>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files)} />
        <Button variant="secondary" size="sm" icon={<Upload className="h-4 w-4" />} loading={busy} onClick={() => input.current?.click()}>
          {t("website.addPictures")}
        </Button>
      </div>
    </div>
  );
}
