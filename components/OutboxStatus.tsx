"use client";

import Link from "next/link";
import { CloudOff, Download, RefreshCw } from "lucide-react";
import { t } from "@/lib/i18n";
import { useInstallPrompt, useOutbox } from "@/lib/offline";
import { cn } from "./ui";

/**
 * Header status for work done without a connection: says when the phone is offline and how
 * many records are still waiting to be sent, and offers to install the app where the browser allows it.
 */
export function OutboxStatus({ className }: { className?: string }) {
  const box = useOutbox();
  const install = useInstallPrompt();
  const pending = box.waiting + box.failed;

  return (
    <div className={cn("flex items-center gap-1", className)}>
      {install && (
        <button
          type="button"
          onClick={install}
          className="hidden items-center gap-1.5 rounded-control px-2 py-1 text-sm text-ink-2 hover:bg-line-soft hover:text-ink sm:inline-flex"
        >
          <Download className="h-4 w-4" aria-hidden />
          {t("offline.install")}
        </button>
      )}
      {(!box.online || pending > 0) && (
        <Link
          href="/phone#outbox"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium",
            box.failed ? "bg-bad-tint text-bad" : !box.online ? "bg-warn-tint text-warn" : "bg-brand-tint text-brand",
          )}
          title={!box.online ? t("offline.offlineHint") : undefined}
        >
          {!box.online ? (
            <CloudOff className="h-4 w-4" aria-hidden />
          ) : (
            <RefreshCw className={cn("h-4 w-4", box.busy && "animate-spin")} aria-hidden />
          )}
          <span>
            {!box.online && !pending
              ? t("offline.offline")
              : box.failed
                ? t("offline.needAttention", { n: box.failed })
                : t("offline.waiting", { n: pending })}
          </span>
        </Link>
      )}
    </div>
  );
}
