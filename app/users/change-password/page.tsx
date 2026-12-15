"use client";

import { AppShell } from "@/components/AppShell";
import { PasswordForm } from "@/components/account/AccountForms";
import { Loading } from "@/components/ui";
import { t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

export default function Page() {
  const user = useCurrentUser();
  if (!user) return null;

  return (
    <AppShell title={t("common.changePassword")} subtitle={t("changePassword.chooseANewPassword")}
      breadcrumb={[{ label: t("profile.myProfile"), href: "/users/profile" }, { label: t("common.changePassword") }]}>
      <div className="max-w-4xl">
        <PasswordForm />
      </div>
    </AppShell>
  );
}
