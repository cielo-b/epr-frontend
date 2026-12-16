"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ButtonLink, Tabs } from "@/components/ui";
import { EntriesPanel } from "@/components/website/EntriesPanel";
import { MessagesPanel } from "@/components/website/MessagesPanel";
import { SiteSettingsPanel } from "@/components/website/SiteSettingsPanel";
import { SITE_URL } from "@/components/website/shared";
import { t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

type Tab = "content" | "messages" | "site";

/** The public website (epr.rw): its content, the messages people send through it, and its texts and contacts. */
export default function WebsitePage() {
  const user = useCurrentUser();
  const [tab, setTab] = useState<Tab>("content");
  if (!user) return null;
  return (
    <AppShell
      title={t("website.website")}
      subtitle={t("website.subtitle")}
      actions={
        <ButtonLink href={SITE_URL} variant="secondary" icon={<ExternalLink className="h-4 w-4" />}>
          {t("website.openSite")}
        </ButtonLink>
      }
    >
      <div className="flex flex-col gap-6">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "content", label: t("website.content") },
            { value: "messages", label: t("website.messages") },
            { value: "site", label: t("website.siteDetails") },
          ]}
        />
        {tab === "content" && <EntriesPanel />}
        {tab === "messages" && <MessagesPanel />}
        {tab === "site" && <SiteSettingsPanel />}
      </div>
    </AppShell>
  );
}
