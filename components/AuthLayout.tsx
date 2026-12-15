"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import LanguageSwitcher from "./LanguageSwitcher";

/** Frame of the sign-in, forgotten-password and set-password pages. */
export function AuthLayout({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="imigongo-lg relative hidden w-[42%] max-w-xl lg:block" aria-hidden>
        <div className="absolute inset-x-10 bottom-10 rounded-panel bg-surface p-8">
          <Image src="/img/logo.png" alt="" width={56} height={56} className="h-14 w-14 object-contain" />
          <p className="mt-5 font-serif text-xl font-semibold leading-snug text-ink">{t("shell.churchName")}</p>
          <p className="mt-2 text-base text-ink-2">{t("login.tagline")}</p>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <div className="imigongo h-2 lg:hidden" aria-hidden />
        <div className="flex items-center justify-between px-6 py-4 sm:px-10">
          <span className="flex items-center gap-2 lg:invisible">
            <Image src="/img/logo.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
            <span className="font-serif text-md font-semibold text-ink">EPR</span>
          </span>
          <LanguageSwitcher />
        </div>

        <main className="flex flex-1 items-center justify-center px-6 pb-16 sm:px-10">
          <div className="w-full max-w-sm">
            <h1 className="font-serif text-2xl font-semibold text-ink">{title}</h1>
            {description && <p className="mt-2 text-base text-ink-2">{description}</p>}
            <div className="mt-8">{children}</div>
            {footer && <div className="mt-8 border-t border-line-soft pt-6 text-base text-ink-2">{footer}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}

export { Notice } from "./ui";
