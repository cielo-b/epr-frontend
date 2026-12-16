"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, History, Settings, UserCog } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CountBars } from "@/components/charts/CountBars";
import {
  Badge,
  ButtonLink,
  DetailList,
  Figures,
  Loading,
  Panel,
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { fmtDate, fmtMoney, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

interface Health {
  status: string;
  database: string;
  timestamp: string;
  uptime: number;
}

interface Dashboard {
  overview: {
    totalUsers: number;
    activeUsers: number;
    totalPresbyteries: number;
    totalParishes: number;
    totalCommunities: number;
    totalMembers: number;
    totalContributions: number;
    totalEvents: number;
  };
  usersByRole: { role: string; count: number }[];
  recentUsers: { id: string; firstName: string; lastName: string; email: string; role: string; createdAt: string }[];
}

const uptime = (s: number) => t("adminDashboard.uptimeValue", { 0: Math.floor(s / 86400), 1: Math.floor((s % 86400) / 3600), 2: Math.floor((s % 3600) / 60) });

export default function AdminDashboardPage() {
  const user = useCurrentUser();
  const router = useRouter();
  const [data, setData] = useState<Dashboard | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const isAdmin = user?.role === "SUPERADMIN";

  useEffect(() => {
    if (!user) return;
    if (!isAdmin) {
      router.replace("/epr-dashboard");
      return;
    }
    api.get("/admin/dashboard").then((r) => setData(r.data));
    api.get("/admin/system-health").then((r) => setHealth(r.data)).catch(() => setHealth(null));
  }, [user, isAdmin, router]);

  if (!user || !isAdmin) return null;

  const healthy = health?.status === "healthy";

  return (
    <AppShell
      title={t("adminDashboard.systemAdministration")}
      subtitle={t("adminDashboard.accountsSettingsAndSystemStatus")}
      actions={
        <>
          <ButtonLink href="/admin/audit-logs" icon={<History className="h-4 w-4" />}>{t("shell.activityLog")}</ButtonLink>
          <ButtonLink href="/settings" icon={<Settings className="h-4 w-4" />}>{t("common.systemSettings")}</ButtonLink>
          <ButtonLink href="/users" variant="primary" icon={<UserCog className="h-4 w-4" />}>{t("adminDashboard.allAccounts")}</ButtonLink>
        </>
      }
    >
      {!data ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-6">
          <Figures
            items={[
              { label: t("adminDashboard.accounts"), value: fmtNum(data.overview.totalUsers), note: t("adminDashboard.activeOf", { 0: fmtNum(data.overview.activeUsers) }) },
              { label: t("common.members2"), value: fmtNum(data.overview.totalMembers) },
              { label: t("common.parishes"), value: fmtNum(data.overview.totalParishes) },
              { label: t("adminDashboard.events"), value: fmtNum(data.overview.totalEvents) },
              { label: t("common.totalReceived"), value: fmtMoney(data.overview.totalContributions) },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title={t("adminDashboard.systemStatus")}>
              {health ? (
                <DetailList
                  items={[
                    {
                      label: t("common.status"),
                      value: (
                        <Badge tone={healthy ? "ok" : "bad"}>
                          {healthy ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <AlertCircle className="h-3.5 w-3.5" aria-hidden />}
                          {tEnum("healthStatus", health.status)}
                        </Badge>
                      ),
                    },
                    { label: t("adminDashboard.databaseCol"), value: t(health.database === "connected" ? "common.dbConnected" : "common.dbDisconnected") },
                    { label: t("adminDashboard.uptime"), value: uptime(health.uptime) },
                    { label: t("adminDashboard.checkedAt"), value: fmtDate(health.timestamp, true) },
                  ]}
                />
              ) : (
                <Loading />
              )}
            </Panel>
            <Panel title={t("adminDashboard.accountsByRole")}>
              <CountBars
                rows={[...data.usersByRole].sort((a, b) => b.count - a.count).map((r) => ({ label: tEnum("role", r.role), count: Number(r.count) }))}
              />
            </Panel>
          </div>

          <Panel
            flush
            title={t("adminDashboard.latestAccounts")}
            actions={<ButtonLink href="/users" size="sm">{t("adminDashboard.allAccounts")}</ButtonLink>}
          >
            <Table phoneHide={[3]} label={t("adminDashboard.latestAccounts")}>
              <THead>
                <Th>{t("users.name")}</Th>
                <Th>{t("users.role")}</Th>
                <Th>{t("users.createdCol")}</Th>
              </THead>
              <TBody>
                {!data.recentUsers.length ? (
                  <TableState colSpan={3} empty={t("users.noAccountsFound")} />
                ) : (
                  data.recentUsers.map((u) => (
                    <Tr key={u.id}>
                      <Td>
                        <div className="font-medium">{u.firstName} {u.lastName}</div>
                        <div className="text-sm text-ink-2">{u.email}</div>
                      </Td>
                      <Td>{tEnum("role", u.role)}</Td>
                      <Td className="text-ink-2">{fmtDate(u.createdAt)}</Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
