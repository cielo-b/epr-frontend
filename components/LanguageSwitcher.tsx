"use client";

import { Languages } from "lucide-react";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { LANGS, Lang } from "@/lib/i18n/core";
import { cn } from "./ui";

/**
 * Language picker. When signed in, the choice is also saved on the account,
 * so emails and notifications arrive in the same language.
 */
export default function LanguageSwitcher({ className = "" }: { className?: string }) {
    const { lang, setLang, t } = useI18n();

    const change = (l: Lang) => {
        setLang(l);
        const u = authService.getUser();
        if (u) {
            api.patch("/users/me", { preferredLanguage: l }).catch(() => undefined);
            authService.setUser({ ...u, preferredLanguage: l } as any);
        }
    };

    return (
        <label className={cn("relative flex items-center text-sm text-ink-2", className)}>
            <Languages className="pointer-events-none absolute left-2 h-4 w-4" aria-hidden />
            <span className="sr-only">{t("common.language")}</span>
            <select
                value={lang}
                onChange={(e) => change(e.target.value as Lang)}
                className="h-8 cursor-pointer appearance-none rounded-control border border-transparent bg-transparent pl-8 pr-2 text-sm text-ink-2 hover:border-line hover:text-ink focus:border-brand focus:outline-none"
            >
                {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                ))}
            </select>
        </label>
    );
}
