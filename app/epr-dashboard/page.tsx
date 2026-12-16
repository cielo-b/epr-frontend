"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Coins, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CountBars } from "@/components/charts/CountBars";
import { MoneyChart, MonthRow } from "@/components/charts/MoneyChart";
import {
  ButtonLink,
  EmptyState,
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
import { authService } from "@/lib/auth";
import { fmtMoney, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

interface PresbyteryRow {
  id: string;
  name: string;
  totalParishes: number;
  totalCommunities: number;
  totalMembers: number;
}

interface Data {
  overview: { totalPresbyteries: number; totalParishes: number; totalCommunities: number; totalMembers: number; totalContributions: number };
  presbyteries: PresbyteryRow[];
  newMembers: number;
  spent: number | null;
  clergy: number | null;
  months: MonthRow[];
  byStatus: { status: string; count: number }[];
  sacraments: { type: string; count: number }[];
}

const num = (v: unknown) => Number(v) || 0;
const monthKey = (d: string) => new Date(d).toISOString().slice(0, 7);

export default function DashboardPage() {
  const user = useCurrentUser();
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    if (!user) return;
    // The overview is open to everyone, limited to their part of the church. The other figures
    // each need their own permission, so a refusal just leaves that part out.
    const optional = (path: string) => api.get(path).then((r) => r.data).catch(() => null);
    const yearStart = `${new Date().getFullYear()}-01-01`;
    Promise.all([
      api.get("/admin/dashboard").then((r) => r.data),
      optional("/admin/statistics/financial"),
      optional("/admin/statistics/expenses"),
      optional("/admin/statistics/clergy"),
      optional("/admin/statistics/church"),
      optional(`/sacraments/statistics?startDate=${yearStart}`),
    ]).then(([dash, money, expenses, clergy, church, sacraments]) => {
      const months = new Map<string, MonthRow>();
      const row = (m: string) => months.get(monthKey(m)) ?? { month: m, income: 0, expense: 0 };
      for (const r of money?.byMonth ?? []) months.set(monthKey(r.month), { ...row(r.month), income: num(r.total) });
      for (const r of expenses?.byMonth ?? []) months.set(monthKey(r.month), { ...row(r.month), expense: num(r.total) });
      setData({
        overview: dash.overview,
        presbyteries: dash.presbyteryStats ?? [],
        newMembers: num(dash.recentActivity?.newMembers),
        spent: expenses ? num(expenses.total?.amount) : null,
        clergy: clergy ? num(clergy.total) : null,
        months: Array.from(months.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-12)
          .map(([, v]) => v),
        byStatus: (church?.members?.byStatus ?? []).map((s: { status: string; count: string }) => ({ status: s.status, count: num(s.count) })),
        sacraments: (sacraments?.byType ?? []).map((s: { type: string; count: string }) => ({ type: s.type, count: num(s.count) })),
      });
    });
  }, [user]);

  if (!user) return null;

  const shortcuts = (
    <>
      {authService.can("EVENTS", "CREATE") && (
        <ButtonLink href="/events" icon={<CalendarPlus className="h-4 w-4" />}>{t("common.planAnEvent")}</ButtonLink>
      )}
      {authService.can("CONTRIBUTIONS", "CREATE") && (
        <ButtonLink href="/contributions" icon={<Coins className="h-4 w-4" />}>{t("dashboard.recordAContribution")}</ButtonLink>
      )}
      {authService.can("MEMBERS", "CREATE") && (
        <ButtonLink href="/members" variant="primary" icon={<UserPlus className="h-4 w-4" />}>{t("dashboard.registerAMember")}</ButtonLink>
      )}
    </>
  );

  return (
    <AppShell title={t("common.dashboard")} subtitle={t("dashboard.presbyterianChurchInRwandaManagementSystem")} actions={shortcuts}>
      {!data ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-6">
          <Figures
            items={[
              { label: t("common.members2"), value: fmtNum(data.overview.totalMembers), note: t("dashboard.newIn30Days", { 0: fmtNum(data.newMembers) }) },
              {
                label: t("common.parishes"),
                value: fmtNum(data.overview.totalParishes),
                note: t("dashboard.presbyteriesAndCommunities", { 0: fmtNum(data.overview.totalPresbyteries), 1: fmtNum(data.overview.totalCommunities) }),
              },
              ...(data.clergy !== null ? [{ label: t("dashboard.ministers"), value: fmtNum(data.clergy) }] : []),
              { label: t("common.totalReceived"), value: fmtMoney(data.overview.totalContributions) },
              ...(data.spent !== null ? [{ label: t("common.totalSpent"), value: fmtMoney(data.spent) }] : []),
            ]}
          />

          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Panel title={t("dashboard.moneyInAndOut")} description={t("dashboard.incomeAndSpendingByMonth")}>
              {data.months.length ? <MoneyChart rows={data.months} /> : <p className="py-10 text-center text-base text-ink-2">{t("dashboard.noMoneyYet")}</p>}
            </Panel>
            <div className="flex flex-col gap-6">
              {data.byStatus.length > 0 && (
                <Panel title={t("dashboard.membersByStatus")}>
                  <CountBars rows={data.byStatus.map((s) => ({ label: tEnum("memberStatus", s.status), count: s.count }))} />
                </Panel>
              )}
              {data.sacraments.length > 0 && (
                <Panel title={t("dashboard.sacramentsThisYear")}>
                  <CountBars rows={data.sacraments.map((s) => ({ label: tEnum("sacramentType", s.type), count: s.count }))} />
                </Panel>
              )}
            </div>
          </div>

          <Panel flush title={t("dashboard.byPresbytery")}>
            <Table phoneHide={[2, 3]} label={t("dashboard.byPresbytery")}>
              <THead>
                <Th>{t("common.presbytery")}</Th>
                <Th align="right">{t("common.parishes")}</Th>
                <Th align="right">{t("common.communities")}</Th>
                <Th align="right">{t("common.members")}</Th>
              </THead>
              <TBody>
                {!data.presbyteries.length ? (
                  <TableState colSpan={4} empty={<EmptyState title={t("list.noPresbyteries")} />} />
                ) : (
                  data.presbyteries.map((p) => (
                    <Tr key={p.id} onClick={() => router.push(`/presbyteries/${p.id}`)}>
                      <Td className="font-medium">{p.name}</Td>
                      <Td align="right">{fmtNum(p.totalParishes)}</Td>
                      <Td align="right">{fmtNum(p.totalCommunities)}</Td>
                      <Td align="right">{fmtNum(p.totalMembers)}</Td>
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
