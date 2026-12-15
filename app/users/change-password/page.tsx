"use client";
import { t } from "@/lib/i18n";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { authService, User } from "@/lib/auth";
import { useToast } from "@/components/ToastProvider";
import { AppShell } from "@/components/AppShell";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  useEffect(() => {
    const current = authService.getUser();
    if (!current) {
      router.push("/login");
      return;
    }
    setUser(current);
    setLoading(false);
  }, [router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.newPassword || form.newPassword.length < 8) {
      addToast(t("changePassword.thePasswordMustHaveAtLeast"), "error");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      addToast(t("changePassword.theTwoPasswordsAreDifferent"), "error");
      return;
    }
    setSaving(true);
    try {
      await api.post("/users/me/password", { currentPassword: form.currentPassword, newPassword: form.newPassword });
      // Changing the password signs out every session, this one included: sign in again with the new password.
      addToast(t("changePassword.passwordChangedPleaseSignInAgain"), "success");
      authService.logout();
      router.push("/login");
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
      title={t("common.changePassword")}
      subtitle={t("changePassword.chooseANewPassword")}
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
            <div>
              <label className="label">{t("changePassword.currentPassword")}</label>
              <input
                type="password"
                name="currentPassword"
                autoComplete="current-password"
                value={form.currentPassword}
                onChange={handleChange}
                className="input"
                required
              />
            </div>
            <div>
              <label className="label">{t("common.newPassword")}</label>
              <input
                type="password"
                name="newPassword"
                value={form.newPassword}
                onChange={handleChange}
                className="input"
                required
              />
              <p className="text-xs text-gray-500 mt-1">{t("changePassword.atLeast8Characters")}</p>
            </div>
            <div>
              <label className="label">{t("common.typeTheNewPasswordAgain")}</label>
              <input
                type="password"
                name="confirmPassword"
                value={form.confirmPassword}
                onChange={handleChange}
                className="input"
                required
              />
            </div>
            <div className="flex justify-end gap-3">
              <Link href="/users/profile" className="btn btn-ghost">
                {t("common.cancel")}
              </Link>
              <button type="submit" disabled={saving} className="btn btn-primary">
                {saving ? t("common.saving2") : t("changePassword.changePassword")}
              </button>
            </div>
          </form>
        </div>
      </main>
    </AppShell>
  );
}

