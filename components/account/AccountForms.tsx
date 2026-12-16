"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Avatar, Badge, Button, DetailList, Field, FieldRow, Input, Loading, Panel, Select } from "@/components/ui";
import api from "@/lib/api";
import { authService, User } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { fmtDate, t, tEnum, useI18n } from "@/lib/i18n";
import { LANGS, Lang } from "@/lib/i18n/core";

export interface Me extends User {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Uploaded files are served next to the API, not under /api. */
export const fileUrl = (path?: string) => {
  if (!path) return undefined;
  if (path.startsWith("http")) return path;
  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api").replace(/\/api\/?$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
};

/** The signed-in person's own record, fresh from the API. */
export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const { addToast } = useToast();
  useEffect(() => {
    api.get("/users/me").then((r) => setMe(r.data)).catch((err) => addToast(apiError(err), "error"));
  }, [addToast]);
  return [me, setMe] as const;
}

export function ProfileSummary({ me, onChange }: { me: Me; onChange: (m: Me) => void }) {
  const { addToast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const name = `${me.firstName} ${me.lastName}`;

  const upload = async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    setUploading(true);
    try {
      const res = await api.post("/users/profile-image", body, { headers: { "Content-Type": "multipart/form-data" } });
      onChange(res.data);
      authService.setUser(res.data);
      addToast(t("profile.photoUpdated"), "success");
    } catch {
      addToast(t("profile.thePhotoCouldNotBeUploaded"), "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Panel>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-3">
          <Avatar name={name} src={fileUrl(me.avatarUrl)} size="lg" className="!h-24 !w-24 !text-2xl" />
          <Button variant="secondary" size="sm" icon={<Camera className="h-4 w-4" />} loading={uploading} onClick={() => input.current?.click()}>
            {t("profile.changePhoto")}
          </Button>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label={t("profile.changePhoto")}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <DetailList
            items={[
              { label: t("profile.fullName"), value: name },
              { label: t("profile.emailAddress"), value: me.email },
              { label: t("profile.role"), value: tEnum("role", me.role) },
              {
                label: t("profile.accountStatus"),
                value: <Badge tone={me.isActive ? "ok" : "neutral"}>{me.isActive ? t("common.active") : t("common.inactive")}</Badge>,
              },
              { label: t("profile.createdOn"), value: fmtDate(me.createdAt) },
              { label: t("profile.lastChanged"), value: fmtDate(me.updatedAt) },
            ]}
          />
        </div>
      </div>
    </Panel>
  );
}

export function DetailsForm({ me, onSaved }: { me: Me; onSaved?: (m: Me) => void }) {
  const { addToast } = useToast();
  const { setLang } = useI18n();
  const [form, setForm] = useState({ firstName: me.firstName, lastName: me.lastName, phone: me.phone ?? "", preferredLanguage: me.preferredLanguage ?? "" });
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // The email address is changed by an administrator, not here.
      await api.patch("/users/me", clean(form));
      const next: Me = { ...me, firstName: form.firstName, lastName: form.lastName, phone: form.phone || null, preferredLanguage: (form.preferredLanguage || null) as Me["preferredLanguage"] };
      authService.setUser(next);
      onSaved?.(next);
      if (form.preferredLanguage) setLang(form.preferredLanguage as Lang);
      addToast(t("updateInfo.yourDetailsWereSaved"), "success");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title={t("updateInfo.editMyDetails")} description={t("updateInfo.yourNameAndLanguage")}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FieldRow>
          <Field label={t("common.firstName2")} required>
            <Input value={form.firstName} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} required autoComplete="given-name" />
          </Field>
          <Field label={t("common.lastName2")} required>
            <Input value={form.lastName} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} required autoComplete="family-name" />
          </Field>
        </FieldRow>
        <FieldRow>
          <Field label={t("common.email")} hint={t("updateInfo.toChangeYourEmailAddressAsk")}>
            <Input value={me.email} disabled />
          </Field>
          <Field label={t("updateInfo.languageForTheSystemAndEmails")}>
            <Select value={form.preferredLanguage} onChange={(e) => setForm((f) => ({ ...f, preferredLanguage: e.target.value }))}>
              <option value="">{t("common.systemDefault")}</option>
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </Select>
          </Field>
        </FieldRow>
        <FieldRow>
          <Field label={t("field.phone")} hint={t("people.phoneHint")}>
            <Input type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+250 7…" autoComplete="tel" />
          </Field>
          <div />
        </FieldRow>
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>{t("common.saveChanges2")}</Button>
        </div>
      </form>
    </Panel>
  );
}

export function PasswordForm() {
  const { addToast } = useToast();
  const router = useRouter();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const mismatch = !!form.confirm && form.confirm !== form.newPassword;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mismatch) return;
    setSaving(true);
    try {
      await api.post("/users/me/password", { currentPassword: form.currentPassword, newPassword: form.newPassword });
      addToast(t("changePassword.passwordChangedPleaseSignInAgain"), "success");
      authService.logout();
      router.push("/login");
    } catch (err) {
      addToast(apiError(err), "error");
      setSaving(false);
    }
  };

  return (
    <Panel title={t("common.changePassword")} description={t("changePassword.chooseANewPassword")}>
      <form onSubmit={submit} className="flex max-w-md flex-col gap-4">
        <Field label={t("changePassword.currentPassword")} required>
          <Input type="password" value={form.currentPassword} onChange={(e) => setForm((f) => ({ ...f, currentPassword: e.target.value }))} required autoComplete="current-password" />
        </Field>
        <Field label={t("common.newPassword")} hint={t("changePassword.atLeast8Characters")} required>
          <Input type="password" value={form.newPassword} onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))} required minLength={8} autoComplete="new-password" />
        </Field>
        <Field label={t("common.typeTheNewPasswordAgain")} error={mismatch ? t("changePassword.theTwoPasswordsAreDifferent") : undefined} required>
          <Input type="password" value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} required autoComplete="new-password" />
        </Field>
        <div>
          <Button type="submit" loading={saving} disabled={mismatch}>{t("changePassword.changePassword")}</Button>
        </div>
      </form>
    </Panel>
  );
}

