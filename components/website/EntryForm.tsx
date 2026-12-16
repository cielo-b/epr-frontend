"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, Field, FieldGroup, FieldRow, Input, Modal, Notice, Select, Textarea } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { t } from "@/lib/i18n";
import { usePlaces } from "@/lib/usePlaces";
import { itemsOf } from "@/lib/usePagedList";
import { ImageField, ImagesField, KINDS, LANGS, LangTabs, textOf, type Kind, type Lang, type WebEntry, type WebText } from "./shared";

/** Which parts of the form each kind of entry uses. */
const PARTS: Record<Kind, { body: boolean; summary: boolean; image: boolean; images: boolean; link: boolean; order: boolean }> = {
  news: { body: true, summary: true, image: true, images: true, link: false, order: false },
  page: { body: true, summary: true, image: true, images: false, link: false, order: true },
  department: { body: true, summary: true, image: true, images: false, link: false, order: true },
  presbytery: { body: true, summary: true, image: true, images: false, link: false, order: true },
  business: { body: true, summary: true, image: true, images: false, link: true, order: true },
  partner: { body: false, summary: false, image: true, images: false, link: true, order: true },
  gallery: { body: false, summary: true, image: true, images: true, link: false, order: true },
  slide: { body: false, summary: true, image: true, images: false, link: true, order: true },
};

type Form = {
  kind: Kind;
  title: WebText;
  summary: WebText;
  body: WebText;
  imageUrl: string;
  images: string[];
  linkUrl: string;
  section: string;
  presbyteryId: string;
  sortOrder: string;
  published: boolean;
  publishedAt: string;
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const empty = (kind: Kind): Form => ({
  kind, title: {}, summary: {}, body: {}, imageUrl: "", images: [], linkUrl: "", section: "", presbyteryId: "", sortOrder: "0", published: false, publishedAt: "",
});

export function EntryForm({ open, entry, kind, onClose, onSaved }: { open: boolean; entry: WebEntry | null; kind: Kind; onClose: () => void; onSaved: () => void }) {
  const { addToast } = useToast();
  const [form, setForm] = useState<Form>(empty(kind));
  const [lang, setLang] = useState<Lang>("en");
  const [saving, setSaving] = useState(false);
  const [departments, setDepartments] = useState<WebEntry[]>([]);
  const { presbyteries } = usePlaces(open && form.kind === "presbytery");
  const parts = PARTS[form.kind];

  useEffect(() => {
    if (!open) return;
    setLang("en");
    setForm(
      entry
        ? {
            kind: entry.kind, title: entry.title ?? {}, summary: entry.summary ?? {}, body: entry.body ?? {}, imageUrl: entry.imageUrl ?? "",
            images: entry.images ?? [], linkUrl: entry.linkUrl ?? "", section: entry.section ?? "", presbyteryId: entry.presbyteryId ?? "",
            sortOrder: String(entry.sortOrder ?? 0), published: entry.published, publishedAt: entry.publishedAt?.slice(0, 10) ?? "",
          }
        : empty(kind),
    );
  }, [open, entry, kind]);

  useEffect(() => {
    if (!open || form.kind !== "news") return;
    api.get("/website/entries", { params: { kind: "department", limit: 100 } }).then((r) => setDepartments(itemsOf(r.data))).catch(() => undefined);
  }, [open, form.kind]);

  const filled = useMemo(() => Object.fromEntries(LANGS.map((l) => [l, !!form.title[l]?.trim()])) as Record<Lang, boolean>, [form.title]);
  const setText = (k: "title" | "summary" | "body") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: { ...f[k], [lang]: e.target.value } }));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textOf(form.title)) {
      addToast(t("website.giveATitle"), "error");
      return;
    }
    setSaving(true);
    const trim = (x: WebText) => Object.fromEntries(Object.entries(x).filter(([, v]) => v?.trim()));
    const payload = {
      kind: form.kind,
      title: trim(form.title),
      summary: trim(form.summary),
      body: trim(form.body),
      imageUrl: form.imageUrl || undefined,
      images: form.images,
      linkUrl: form.linkUrl.trim() || undefined,
      section: form.section || undefined,
      presbyteryId: form.presbyteryId || undefined,
      sortOrder: Number(form.sortOrder) || 0,
      published: form.published,
      publishedAt: form.publishedAt || undefined,
    };
    try {
      if (entry) await api.patch(`/website/entries/${entry.id}`, { ...payload, imageUrl: form.imageUrl || null, linkUrl: form.linkUrl.trim() || null });
      else await api.post("/website/entries", payload);
      addToast(form.published ? t("website.savedAndPublished") : t("website.savedAsDraft"), "success");
      onSaved();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={entry ? t("website.editKind", { 0: t(`website.kind_${form.kind}`) }) : t("website.newKind", { 0: t(`website.kind_${form.kind}`) })}
      onSubmit={save}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("common.discard")}</Button>
          <Button type="submit" loading={saving}>{form.published ? t("website.saveAndPublish") : t("website.saveDraft")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {!entry && (
          <Field label={t("website.whatIsIt")}>
            <Select value={form.kind} onChange={(e) => set("kind", e.target.value as Kind)}>
              {KINDS.map((k) => <option key={k} value={k}>{cap(t(`website.kind_${k}`))}</option>)}
            </Select>
          </Field>
        )}

        <FieldGroup title={t("website.text")} description={t("website.textHint")}>
          <LangTabs value={lang} onChange={setLang} filled={filled} />
          <Field label={form.kind === "partner" ? t("website.partnerName") : t("website.title")} required={lang === "en" && !textOf(form.title)}>
            <Input value={form.title[lang] ?? ""} onChange={setText("title")} lang={lang} />
          </Field>
          {parts.summary && (
            <Field label={t("website.summary")} hint={t("website.summaryHint")}>
              <Textarea rows={2} value={form.summary[lang] ?? ""} onChange={setText("summary")} lang={lang} />
            </Field>
          )}
          {parts.body && (
            <Field label={t("website.body")} hint={t("website.markdownHint")}>
              <Textarea rows={14} value={form.body[lang] ?? ""} onChange={setText("body")} lang={lang} className="font-mono text-sm" />
            </Field>
          )}
          {lang !== "en" && !form.title[lang] && form.title.en && <Notice tone="info">{t("website.fallsBackToEnglish")}</Notice>}
        </FieldGroup>

        <FieldGroup title={t("website.picturesAndLinks")}>
          {parts.image && (
            <Field label={form.kind === "partner" ? t("website.logo") : t("website.mainPicture")}>
              <ImageField value={form.imageUrl} onChange={(v) => set("imageUrl", v)} />
            </Field>
          )}
          {parts.images && (
            <Field label={form.kind === "gallery" ? t("website.albumPictures") : t("website.morePictures")}>
              <ImagesField value={form.images} onChange={(v) => set("images", v)} />
            </Field>
          )}
          {parts.link && (
            <Field label={t("website.link")} hint={t("website.linkHint")}>
              <Input type="url" value={form.linkUrl} onChange={(e) => set("linkUrl", e.target.value)} placeholder="https://" />
            </Field>
          )}
          {form.kind === "news" && (
            <Field label={t("website.department")} hint={t("website.departmentHint")}>
              <Select value={form.section} onChange={(e) => set("section", e.target.value)}>
                <option value="">{t("website.noDepartment")}</option>
                {departments.map((d) => <option key={d.id} value={d.slug}>{textOf(d.title)}</option>)}
              </Select>
            </Field>
          )}
          {form.kind === "presbytery" && (
            <Field label={t("website.registerPresbytery")} hint={t("website.registerPresbyteryHint")}>
              <Select value={form.presbyteryId} onChange={(e) => set("presbyteryId", e.target.value)}>
                <option value="">{t("website.notLinked")}</option>
                {presbyteries.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          )}
        </FieldGroup>

        <FieldGroup title={t("website.publishing")}>
          <Checkbox
            label={t("website.publishOnSite")}
            description={t("website.publishOnSiteHint")}
            checked={form.published}
            onChange={(e) => set("published", e.target.checked)}
          />
          <FieldRow>
            <Field label={t("website.publicationDate")} hint={t("website.publicationDateHint")}>
              <Input type="date" value={form.publishedAt} onChange={(e) => set("publishedAt", e.target.value)} />
            </Field>
            {parts.order && (
              <Field label={t("website.position")} hint={t("website.positionHint")}>
                <Input type="number" min={0} value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
              </Field>
            )}
          </FieldRow>
        </FieldGroup>
      </div>
    </Modal>
  );
}
