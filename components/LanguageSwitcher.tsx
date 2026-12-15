"use client";

import { Globe } from "lucide-react";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { LANGS, Lang } from "@/lib/i18n/core";

/**
 * Language picker. When signed in, the choice is also saved on the account,
 * so emails and notifications arrive in the same language.
 */
export default function LanguageSwitcher({ className = "" }: { className?: string }) {
    const { lang, setLang, t } = useI18n();

    const change = (l: Lang) => {
        setLang(l);
        if (authService.getUser()) {
            api.patch("/users/me", { preferredLanguage: l }).catch(() => undefined);
            const u = authService.getUser();
            if (u) authService.setUser({ ...u, preferredLanguage: l } as any);
        }
    };

    return (
        <label className={`flex items-center gap-2 text-sm text-gray-600 ${className}`}>
            <Globe className="w-4 h-4 opacity-60" aria-hidden />
            <span className="sr-only">{t("common.language")}</span>
            <select
                value={lang}
                onChange={(e) => change(e.target.value as Lang)}
                className="bg-transparent font-semibold outline-none cursor-pointer"
                aria-label={t("common.language")}
            >
                {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                ))}
            </select>
        </label>
    );
}
