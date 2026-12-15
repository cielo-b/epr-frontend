"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { clean, apiError } from "@/lib/forms";
import { useI18n, t } from "@/lib/i18n";
import { LANGS, Lang } from "@/lib/i18n/core";
import { authService, User } from "@/lib/auth";
import { useToast } from "@/components/ToastProvider";
import { AppShell } from "@/components/AppShell";

export default function UpdateInfoPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { setLang } = useI18n();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    preferredLanguage: "",
  });

  useEffect(() => {
    const current = authService.getUser();
    if (!current) {
      router.push("/login");
      return;
    }
    setUser(current);
    loadProfile(current.id);
  }, [router]);

  const loadProfile = async (id: string) => {
    try {
      const res = await api.get("/users/me");
      setForm({
        firstName: res.data.firstName || "",
        lastName: res.data.lastName || "",
        email: res.data.email || "",
        preferredLanguage: res.data.preferredLanguage || "",
      });
    } catch (error) {
      addToast(apiError(error), "error");
      router.push("/dashboard");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      // Your email address is changed by an administrator, not here.
      await api.patch("/users/me", clean({ firstName: form.firstName, lastName: form.lastName, preferredLanguage: form.preferredLanguage }));
      addToast(t("updateInfo.yourDetailsWereSaved"));
      authService.setUser({
        ...(user as User),
        firstName: form.firstName,
        lastName: form.lastName,
      });
      if (form.preferredLanguage) setLang(form.preferredLanguage as Lang);
      router.push("/users/profile");
    } catch (error: any) {
      addToast(apiError(error), "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        {t("common.loading")}
      </div>
    );
  }

  return (
    <AppShell
      title={t("updateInfo.editMyDetails")}
      subtitle={t("updateInfo.yourNameAndLanguage")}
      userName={`${user.firstName} ${user.lastName}`}
    >
      <main className="max-w-3xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <Link href="/users/profile" className="text-brand-green-600 hover:text-brand-green-800 text-sm">
            {t("common.backToMyProfile")}
          </Link>
        </div>

        <div className="bg-white shadow rounded-lg p-6">
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">{t("common.firstName2")}</label>
                <input
                  name="firstName"
                  value={form.firstName}
                  onChange={handleChange}
                  className="input"
                  required
                />
              </div>
              <div>
                <label className="label">{t("common.lastName2")}</label>
                <input
                  name="lastName"
                  value={form.lastName}
                  onChange={handleChange}
                  className="input"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">{t("common.email")}</label>
                <input type="email" name="email" value={form.email} readOnly className="input bg-gray-50 text-gray-500" />
                <p className="text-xs text-gray-500 mt-1">{t("updateInfo.toChangeYourEmailAddressAsk")}</p>
              </div>
              <div className="sm:col-span-2">
                <label className="label">{t("updateInfo.languageForTheSystemAndEmails")}</label>
                <select name="preferredLanguage" value={form.preferredLanguage} onChange={(e) => setForm((prev) => ({ ...prev, preferredLanguage: e.target.value }))} className="input">
                  <option value="">{t("common.systemDefault")}</option>
                  {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <Link href="/users/profile" className="btn btn-ghost">
                {t("common.cancel")}
              </Link>
              <button type="submit" disabled={saving} className="btn btn-primary">
                {saving ? t("common.saving2") : t("common.saveChanges2")}
              </button>
            </div>
          </form>
        </div>
      </main>
    </AppShell>
  );
}

