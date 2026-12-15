"use client";

import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DetailsForm, useMe } from "@/components/account/AccountForms";
import { Loading } from "@/components/ui";
import { t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

export default function Page() {
  const user = useCurrentUser();
  const router = useRouter();
  const [me] = useMe();
  if (!user) return null;

  return (
    <AppShell title={t("updateInfo.editMyDetails")} subtitle={t("updateInfo.yourNameAndLanguage")}
      breadcrumb={[{ label: t("profile.myProfile"), href: "/users/profile" }, { label: t("updateInfo.editMyDetails") }]}>
      {!me && <Loading />}
      {me && (
        <div className="max-w-4xl">
          <DetailsForm me={me} onSaved={() => router.push("/users/profile")} />
        </div>
      )}
    </AppShell>
  );
}
