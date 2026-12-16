"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, Field, FieldGroup, FieldRow, Input, Loading, Panel, Textarea } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { t } from "@/lib/i18n";
import { ImageField, LANGS, LangTabs, type Lang, type WebText } from "./shared";

type Site = {
  tagline?: WebText; heroTitle?: WebText; heroText?: WebText; footerText?: WebText;
  address?: string; postalAddress?: string; phone?: string; email?: string; heroImageUrl?: string; logoUrl?: string; showLiveFigures?: boolean;
  social?: { facebook?: string; twitter?: string; youtube?: string; instagram?: string };
};

export function SiteSettingsPanel() {
  const { addToast } = useToast();
  const [site, setSite] = useState<Site | null>(null);
  const [lang, setLang] = useState<Lang>("en");
  const [saving, setSaving] = useState(false);
  const canEdit = authService.can("WEBSITE", "UPDATE");

  useEffect(() => {
    api.get<Site>("/website/settings").then((r) => setSite({ showLiveFigures: true, ...r.data })).catch((e) => addToast(apiError(e), "error"));
  }, [addToast]);

  const filled = useMemo(() => Object.fromEntries(LANGS.map((l) => [l, !!site?.heroTitle?.[l]])) as Record<Lang, boolean>, [site]);
  if (!site) return <Loading />;

  const text = (k: "tagline" | "heroTitle" | "heroText" | "footerText") => ({
    value: site[k]?.[lang] ?? "",
    lang,
    disabled: !canEdit,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setSite((s) => ({ ...s, [k]: { ...s?.[k], [lang]: e.target.value } })),
  });
  const plain = (k: "address" | "postalAddress" | "phone" | "email") => ({
    value: site[k] ?? "",
    disabled: !canEdit,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setSite((s) => ({ ...s, [k]: e.target.value })),
  });
  const social = (k: keyof NonNullable<Site["social"]>) => ({
    value: site.social?.[k] ?? "",
    disabled: !canEdit,
    placeholder: "https://",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setSite((s) => ({ ...s, social: { ...s?.social, [k]: e.target.value } })),
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const social = Object.fromEntries(Object.entries(site.social ?? {}).filter(([, v]) => v?.trim()));
    try {
      await api.put("/website/settings", { ...site, social, heroImageUrl: site.heroImageUrl || undefined, logoUrl: site.logoUrl || undefined });
      addToast(t("website.siteSaved"), "success");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <Panel
        title={t("website.siteDetails")}
        description={t("website.siteDetailsHint")}
        actions={canEdit && <Button type="submit" loading={saving}>{t("website.saveChanges")}</Button>}
      >
        <div className="flex max-w-3xl flex-col gap-8">
          <FieldGroup title={t("website.homePage")}>
            <LangTabs value={lang} onChange={setLang} filled={filled} />
            <Field label={t("website.heroTitle")}><Input {...text("heroTitle")} /></Field>
            <Field label={t("website.heroText")}><Textarea rows={3} {...text("heroText")} /></Field>
            <Field label={t("website.tagline")} hint={t("website.taglineHint")}><Input {...text("tagline")} /></Field>
            <Field label={t("website.footerText")}><Textarea rows={2} {...text("footerText")} /></Field>
            <Field label={t("website.logo")} hint={t("website.logoHint")}>
              <ImageField value={site.logoUrl} onChange={(v) => setSite((s) => ({ ...s, logoUrl: v }))} accept="image/png,image/webp,image/jpeg" />
            </Field>
            <Field label={t("website.heroImage")}>
              <ImageField value={site.heroImageUrl} onChange={(v) => setSite((s) => ({ ...s, heroImageUrl: v }))} />
            </Field>
            <Checkbox
              label={t("website.showLiveFigures")}
              description={t("website.showLiveFiguresHint")}
              checked={site.showLiveFigures !== false}
              disabled={!canEdit}
              onChange={(e) => setSite((s) => ({ ...s, showLiveFigures: e.target.checked }))}
            />
          </FieldGroup>
          <FieldGroup title={t("website.contacts")}>
            <FieldRow>
              <Field label={t("website.phone")}><Input type="tel" {...plain("phone")} /></Field>
              <Field label={t("website.email")}><Input type="email" {...plain("email")} /></Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("website.address")}><Input {...plain("address")} /></Field>
              <Field label={t("website.postalAddress")}><Input {...plain("postalAddress")} /></Field>
            </FieldRow>
          </FieldGroup>
          <FieldGroup title={t("website.socialMedia")}>
            <FieldRow>
              <Field label="Facebook"><Input type="url" {...social("facebook")} /></Field>
              <Field label="X (Twitter)"><Input type="url" {...social("twitter")} /></Field>
            </FieldRow>
            <FieldRow>
              <Field label="YouTube"><Input type="url" {...social("youtube")} /></Field>
              <Field label="Instagram"><Input type="url" {...social("instagram")} /></Field>
            </FieldRow>
          </FieldGroup>
        </div>
      </Panel>
    </form>
  );
}
