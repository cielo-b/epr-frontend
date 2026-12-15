"use client";
import { AuthLayout, Notice } from "@/components/AuthLayout";
import { Button, ButtonLink, Field, Input, Loading } from "@/components/ui";
import { t } from "@/lib/i18n";

import { useState, Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { useToast } from "@/components/ToastProvider";

function SetPasswordContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const token = searchParams.get("token");
    const { addToast } = useToast();

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const isValid = useMemo(() => {
        return password.length >= 8 && password === confirmPassword;
    }, [password, confirmPassword]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!token) {
            setError(t("setPassword.thisLinkIsIncompleteOpenThe"));
            return;
        }

        if (password !== confirmPassword) {
            setError(t("setPassword.theTwoPasswordsAreDifferent"));
            return;
        }

        if (password.length < 8) {
            setError(t("setPassword.thePasswordMustHaveAtLeast"));
            return;
        }

        setLoading(true);
        setError(null);
        try {
            await api.post("/auth/set-password", { token, newPassword: password });
            addToast(t("setPassword.passwordSavedYouCanNowSign"), "success");
            router.push("/login");
        } catch (error: any) {
            const message = apiError(error, t("setPassword.thePasswordCouldNotBeSaved"));
            setError(message);
            addToast(message, "error");
        } finally {
            setLoading(false);
        }
    };

    if (!token) {
        return (
            <AuthLayout title={t("setPassword.thisLinkDoesNotWork")} description={t("setPassword.theLinkIsWrongOrHas")}>
                <ButtonLink href="/login" variant="primary" className="w-full">{t("common.backToSignIn")}</ButtonLink>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout title={t("setPassword.chooseYourPassword")} description={t("setPassword.youWillUseItToSign")}>
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
                {error && <Notice>{error}</Notice>}
                <Field
                    label={t("common.newPassword")}
                    hint={t("setPassword.atLeast8Characters")}
                    error={password.length > 0 && password.length < 8 ? t("setPassword.atLeast8Characters") : undefined}
                >
                    <div className="relative">
                        <Input
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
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
                <Field
                    label={t("common.typeTheNewPasswordAgain")}
                    error={confirmPassword.length > 0 && confirmPassword !== password ? t("setPassword.theTwoPasswordsAreDifferent") : undefined}
                >
                    <Input
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                </Field>
                <Button type="submit" disabled={!isValid} loading={loading} className="w-full">
                    {loading ? t("setPassword.saving") : t("setPassword.savePassword")}
                </Button>
            </form>
        </AuthLayout>
    );
}

export default function SetPasswordPage() {
    return (
        <Suspense fallback={<Loading className="min-h-screen" />}>
            <SetPasswordContent />
        </Suspense>
    );
}
