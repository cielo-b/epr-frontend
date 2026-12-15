"use client";

import { AppShell } from "@/components/AppShell";
import { DetailsForm, PasswordForm, ProfileSummary, useMe } from "@/components/account/AccountForms";
import { Loading } from "@/components/ui";
import { t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

export default function Page() {
  const user = useCurrentUser();
  const [me, setMe] = useMe();
  if (!user) return null;

  return (
    <AppShell title={t("profile.myProfile")} subtitle={t("profile.yourAccountDetails")}>
      {!me && <Loading />}
      {me && (
        <div className="flex max-w-4xl flex-col gap-6">
          <ProfileSummary me={me} onChange={setMe} />
          <DetailsForm me={me} onSaved={setMe} />
          <PasswordForm />
        </div>
      )}
    </AppShell>
  );
}
