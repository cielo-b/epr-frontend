"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { t } from "@/lib/i18n";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { IconButton, cn } from "./ui";

/** One button that flips between light and dark (top bar, sign-in pages). */
export function ThemeToggle({ className }: { className?: string }) {
  const { dark, set } = useTheme();
  return (
    <IconButton label={dark ? t("theme.useLight") : t("theme.useDark")} className={className} onClick={() => set(dark ? "light" : "dark")}>
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </IconButton>
  );
}

const OPTIONS: { value: ThemeChoice; icon: typeof Sun; label: string }[] = [
  { value: "light", icon: Sun, label: "theme.light" },
  { value: "dark", icon: Moon, label: "theme.dark" },
  { value: "system", icon: Monitor, label: "theme.system" },
];

/** Light, dark or same as the device (account menu). */
export function ThemeChoices() {
  const { choice, set } = useTheme();
  return (
    <div role="radiogroup" aria-label={t("theme.title")}>
      <p className="mb-1.5 text-sm text-ink-2">{t("theme.title")}</p>
      <div className="grid grid-cols-3 gap-1 rounded-control bg-paper p-1">
        {OPTIONS.map(({ value, icon: Icon, label }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={choice === value}
            onClick={() => set(value)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-[4px] px-1 py-1.5 text-xs transition-colors",
              choice === value ? "bg-surface font-medium text-ink shadow-sm" : "text-ink-2 hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {t(label)}
          </button>
        ))}
      </div>
    </div>
  );
}
