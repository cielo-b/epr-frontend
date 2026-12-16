"use client";
import { t, useI18n } from "@/lib/i18n";
import api from "@/lib/api";
import Link from "next/link";
import { AuthLayout, Notice } from "@/components/AuthLayout";
import { Button, Field, Input } from "@/components/ui";
import { apiError } from "@/lib/forms";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { authService } from "@/lib/auth";
import { useToast } from "@/components/ToastProvider";

export default function LoginPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { lang, setLang } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(() => {
    return email.trim().length > 3 && password.trim().length >= 6 && !loading;
  }, [email, password, loading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setLoading(true);

    try {
      const res = await authService.login(email, password);
      // Use the language saved on the account; if there is none yet, save the one chosen here.
      const saved = res.user?.preferredLanguage;
      if (saved) setLang(saved);
      else api.patch("/users/me", { preferredLanguage: lang }).catch(() => undefined);
      addToast(t("login.youAreSignedIn"), "success");
      // Members without church duties land on their own record.
      router.push(res.user?.role === "MEMBER" && res.user?.memberId ? "/my-church" : "/epr-dashboard");
    } catch (err: any) {
      const message = apiError(err, t("login.signInFailedCheckYourEmail"));
      addToast(message, "error");
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={t("login.welcomeBack")}
      description={t("login.signInWithYourEmailAddress")}
      footer={
        <>
          {t("login.cannotSignIn")}{" "}
          <a href="mailto:secretariat@epr.rw" className="font-medium text-brand hover:underline">
            {t("login.contactTheGeneralSecretariat")}
          </a>
        </>
      }
    >
      <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
        {error && <Notice>{error}</Notice>}
        <Field label={t("common.emailAddress")}>
          <Input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder={t("common.nameEprRw")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-1.5">
          <Field label={t("login.password")}>
            <div className="relative">
              <Input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-ink-2 hover:text-ink"
              >
                {showPassword ? t("common.hide") : t("common.show")}
              </button>
            </div>
          </Field>
          <Link href="/auth/forgot-password" className="self-end text-sm font-medium text-brand hover:underline">
            {t("login.forgotPassword")}
          </Link>
        </div>
        <Button type="submit" disabled={!canSubmit} loading={loading} className="w-full">
          {loading ? t("login.signingIn") : t("login.signIn")}
        </Button>
      </form>
    </AuthLayout>
  );
}
