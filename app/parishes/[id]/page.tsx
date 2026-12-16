"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Pencil, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  ButtonLink,
  DetailList,
  EmptyState,
  Figures,
  Loading,
  Pagination,
  Panel,
  SearchInput,
  TBody,
  THead,
  Table,
  TableState,
  Tabs,
  Td,
  Th,
  Toolbar,
  Tr,
  statusTone,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { fmtDate, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";

interface Parish {
  id: string;
  name: string;
  code: string;
  description?: string;
  location?: string;
  district?: string;
  sector?: string;
  pastorName?: string;
  pastorEmail?: string;
  pastorPhone?: string;
  administratorName?: string;
  churchAddress?: string;
  churchPhone?: string;
  churchEmail?: string;
  foundedDate?: string;
  presbytery?: { id: string; name: string };
}

interface Stats {
  totalCommunities: number;
  totalMembers: number;
  totalBaptisms: number;
  totalConfirmations: number;
  totalMarriages: number;
}

interface CommunityRow {
  id: string;
  name: string;
  code: string;
  leaderName?: string;
  village?: string;
  cell?: string;
  sector?: string;
  totalMembers: number;
}

interface MemberRow {
  id: string;
  firstName: string;
  lastName: string;
  membershipNumber: string;
  phone?: string;
  status: string;
  community?: { name: string };
}

const or = (v?: string) => v || <span className="text-ink-3">{t("detail.notSet")}</span>;

export default function ParishPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [parish, setParish] = useState<Parish | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [tab, setTab] = useState<"communities" | "members">("communities");
  const communities = usePagedList<CommunityRow>("/communities", { enabled: !!parish && tab === "communities", filters: { parishId: id } });
  const members = usePagedList<MemberRow>("/members", {
    enabled: !!parish && tab === "members" && authService.can("MEMBERS", "VIEW"),
    filters: { parishId: id },
  });

  useEffect(() => {
    if (!user || !id) return;
    Promise.all([api.get(`/parishes/${id}`), api.get(`/parishes/${id}/statistics`)])
      .then(([p, s]) => {
        setParish(p.data);
        setStats(s.data);
      })
      .catch((err) => {
        addToast(err?.response?.status === 404 ? t("detail.notFound") : apiError(err), "error");
        router.push("/parishes");
      });
  }, [user, id, router, addToast]);

  if (!user) return null;

  const crumbs = [
    ...(parish?.presbytery ? [{ label: parish.presbytery.name, href: `/presbyteries/${parish.presbytery.id}` }] : []),
    { label: t("common.parishes"), href: "/parishes" },
    { label: parish?.name ?? "…" },
  ];

  return (
    <AppShell
      title={parish?.name ?? t("parishPage.parish")}
      subtitle={parish ? [parish.code, parish.presbytery?.name].filter(Boolean).join(", ") : undefined}
      breadcrumb={crumbs}
      actions={
        parish &&
        authService.can("PARISHES", "UPDATE") && (
          <ButtonLink href={`/parishes?edit=${id}`} icon={<Pencil className="h-4 w-4" />}>
            {t("common.edit3")}
          </ButtonLink>
        )
      }
    >
      {!parish ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-6">
          {stats && (
            <Figures
              items={[
                { label: t("common.communities"), value: fmtNum(stats.totalCommunities) },
                { label: t("common.members"), value: fmtNum(stats.totalMembers) },
                { label: t("parishPage.baptisms"), value: fmtNum(stats.totalBaptisms) },
                { label: t("parishPage.confirmations"), value: fmtNum(stats.totalConfirmations) },
                { label: t("parishPage.churchMarriages"), value: fmtNum(stats.totalMarriages) },
              ]}
            />
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title={t("parishPage.pastor")}>
              <DetailList
                items={[
                  { label: t("parishPage.pastor"), value: or(parish.pastorName) },
                  { label: t("field.pastorPhone"), value: or(parish.pastorPhone) },
                  { label: t("field.pastorEmail"), value: or(parish.pastorEmail) },
                  { label: t("parishPage.administrator"), value: or(parish.administratorName) },
                ]}
              />
            </Panel>
            <Panel title={t("parishPage.churchContactDetails")}>
              <DetailList
                items={[
                  { label: t("parishPage.address"), value: or([parish.churchAddress || parish.location, parish.sector, parish.district].filter(Boolean).join(", ")) },
                  { label: t("parishPage.phone"), value: or(parish.churchPhone) },
                  { label: t("parishPage.email"), value: or(parish.churchEmail) },
                  { label: t("parishPage.foundedOn"), value: parish.foundedDate ? fmtDate(parish.foundedDate) : or() },
                ]}
              />
            </Panel>
          </div>

          {parish.description && (
            <Panel title={t("parishes.shortHistory")}>
              <p className="max-w-prose whitespace-pre-line text-base text-ink">{parish.description}</p>
            </Panel>
          )}

          <Panel flush>
            <div className="px-5 pt-3">
              <Tabs
                value={tab}
                onChange={setTab}
                items={[
                  { value: "communities", label: t("common.communities"), count: stats?.totalCommunities },
                  ...(authService.can("MEMBERS", "VIEW") ? [{ value: "members" as const, label: t("common.members"), count: stats?.totalMembers }] : []),
                ]}
              />
            </div>
            {tab === "communities" ? (
              <>
                <Toolbar>
                  <SearchInput value={communities.query} onChange={communities.setQuery} placeholder={t("list.searchCommunities")} className="md:w-80" />
                </Toolbar>
                <Table phoneHide={[2, 3]} label={t("common.communities")}>
                  <THead>
                    <Th>{t("common.communityName")}</Th>
                    <Th>{t("common.leader")}</Th>
                    <Th>{t("common.location")}</Th>
                    <Th align="right">{t("common.members")}</Th>
                  </THead>
                  <TBody>
                    {communities.loading && !communities.items.length ? (
                      <TableState colSpan={4} loading />
                    ) : !communities.items.length ? (
                      <TableState
                        colSpan={4}
                        empty={communities.query ? t("common.noResults") : <EmptyState icon={<Users />} title={t("parishPage.noCommunitiesInThisParishYet")} />}
                      />
                    ) : (
                      communities.items.map((c) => (
                        <Tr key={c.id}>
                          <Td>
                            <div className="font-medium">{c.name}</div>
                            <div className="text-sm text-ink-3">{c.code}</div>
                          </Td>
                          <Td>{c.leaderName || <span className="text-ink-3">—</span>}</Td>
                          <Td className="text-ink-2">{[c.village, c.cell, c.sector].filter(Boolean).join(", ") || "—"}</Td>
                          <Td align="right">{fmtNum(c.totalMembers)}</Td>
                        </Tr>
                      ))
                    )}
                  </TBody>
                </Table>
                <Pagination {...communities.pager} />
              </>
            ) : (
              <>
                <Toolbar>
                  <SearchInput value={members.query} onChange={members.setQuery} placeholder={t("list.searchMembers")} className="md:w-80" />
                </Toolbar>
                <Table phoneHide={[2, 3]} label={t("detail.members")}>
                  <THead>
                    <Th>{t("members.member")}</Th>
                    <Th>{t("common.community")}</Th>
                    <Th>{t("field.phone")}</Th>
                    <Th>{t("common.status")}</Th>
                  </THead>
                  <TBody>
                    {members.loading && !members.items.length ? (
                      <TableState colSpan={4} loading />
                    ) : !members.items.length ? (
                      <TableState colSpan={4} empty={members.query ? t("common.noResults") : t("list.noMembers")} />
                    ) : (
                      members.items.map((m) => (
                        <Tr key={m.id}>
                          <Td>
                            <div className="font-medium">{m.firstName} {m.lastName}</div>
                            <div className="text-sm text-ink-3">{m.membershipNumber}</div>
                          </Td>
                          <Td className="text-ink-2">{m.community?.name ?? t("members.noCommunity")}</Td>
                          <Td>{m.phone || <span className="text-ink-3">—</span>}</Td>
                          <Td>
                            <Badge tone={statusTone(m.status)}>{tEnum("memberStatus", m.status)}</Badge>
                          </Td>
                        </Tr>
                      ))
                    )}
                  </TBody>
                </Table>
                <Pagination {...members.pager} />
              </>
            )}
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
