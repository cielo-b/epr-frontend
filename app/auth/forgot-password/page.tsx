"use client";
import Link from "next/link";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, ButtonLink, Field, Input } from "@/components/ui";
import { t } from "@/lib/i18n";

import { useMemo, useState } from "react";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { useToast } from "@/components/ToastProvider";

export default function ForgotPasswordPage() {
    const { addToast } = useToast();
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);

    const canSubmit = useMemo(() => {
        return email.trim().length > 3 && !loading;
    }, [email, loading]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        setLoading(true);

        try {
            await api.post("/auth/forgot-password", { email });
            setSuccess(true);
            addToast(t("forgotPassword.ifTheAddressIsRegisteredA"), "success");
        } catch (err: any) {
            // Even on error we often want to show success to prevent enumeration, but for internal apps error is fine.
            // The backend returns success even if email not found, so this catch handles network errors.
            const message = apiError(err, t("forgotPassword.somethingWentWrongPleaseTryAgain"));
            addToast(message, "error");
        } finally {
            setLoading(false);
        }
    };

    if (success) {
        return (
            <AuthLayout title={t("forgotPassword.checkYourEmail")} description={t("forgotPassword.ifAnAccountExistsForWe", { 0: email })}>
                <div className="flex flex-col gap-3">
                    <ButtonLink href="/login" variant="primary" className="w-full">{t("common.backToSignIn")}</ButtonLink>
                    <Button variant="ghost" onClick={() => setSuccess(false)} className="w-full">{t("forgotPassword.sendTheLinkAgain")}</Button>
                </div>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout
            title={t("forgotPassword.forgotYourPassword")}
            description={t("forgotPassword.enterYourEmailAddressAndWe")}
            footer={<Link href="/login" className="font-medium text-brand hover:underline">{t("forgotPassword.backToSignIn")}</Link>}
        >
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
                <Field label={t("common.emailAddress")}>
                    <Input
                        type="email"
                        autoComplete="email"
                        required
                        placeholder={t("common.nameEprRw")}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </Field>
                <Button type="submit" disabled={!canSubmit} loading={loading} className="w-full">
                    {loading ? t("forgotPassword.sending") : t("forgotPassword.sendTheLink")}
                </Button>
            </form>
        </AuthLayout>
    );
}
