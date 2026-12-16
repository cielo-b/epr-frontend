"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Church, Pencil } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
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
  Td,
  Th,
  Toolbar,
  Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { fmtNum, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";

interface Presbytery {
  id: string;
  name: string;
  description?: string;
  location?: string;
  region?: string;
  leaderName?: string;
  leaderPhone?: string;
  leaderEmail?: string;
  officeAddress?: string;
  officePhone?: string;
  officeEmail?: string;
}

interface Stats {
  totalParishes: number;
  totalCommunities: number;
  totalMembers: number;
}

interface ParishRow {
  id: string;
  name: string;
  code: string;
  pastorName?: string;
  district?: string;
  sector?: string;
  totalCommunities: number;
  totalMembers: number;
}

const or = (v?: string) => v || <span className="text-ink-3">{t("detail.notSet")}</span>;

export default function PresbyteryPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [presbytery, setPresbytery] = useState<Presbytery | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const parishes = usePagedList<ParishRow>("/parishes", { enabled: !!user && !!presbytery, filters: { presbyteryId: id } });

  useEffect(() => {
    if (!user || !id) return;
    Promise.all([api.get(`/presbyteries/${id}`), api.get(`/presbyteries/${id}/statistics`)])
      .then(([p, s]) => {
        setPresbytery(p.data);
        setStats(s.data);
      })
      .catch((err) => {
        addToast(err?.response?.status === 404 ? t("detail.notFound") : apiError(err), "error");
        router.push("/presbyteries");
      });
  }, [user, id, router, addToast]);

  if (!user) return null;

  return (
    <AppShell
      title={presbytery?.name ?? t("presbyteryPage.presbytery")}
      subtitle={presbytery ? [presbytery.location, presbytery.region].filter(Boolean).join(", ") || undefined : undefined}
      breadcrumb={[{ label: t("presbyteries.presbyteries"), href: "/presbyteries" }, { label: presbytery?.name ?? "…" }]}
      actions={
        presbytery &&
        authService.can("PRESBYTERIES", "UPDATE") && (
          <ButtonLink href={`/presbyteries?edit=${id}`} icon={<Pencil className="h-4 w-4" />}>
            {t("common.edit3")}
          </ButtonLink>
        )
      }
    >
      {!presbytery ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-6">
          {stats && (
            <Figures
              items={[
                { label: t("common.parishes"), value: fmtNum(stats.totalParishes) },
                { label: t("common.communities"), value: fmtNum(stats.totalCommunities) },
                { label: t("common.members"), value: fmtNum(stats.totalMembers) },
              ]}
            />
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title={t("presbyteryPage.leadership")}>
              <DetailList
                items={[
                  { label: t("common.leaderSName"), value: or(presbytery.leaderName) },
                  { label: t("common.leaderSPhone"), value: or(presbytery.leaderPhone) },
                  { label: t("common.leaderSEmail"), value: or(presbytery.leaderEmail) },
                ]}
              />
            </Panel>
            <Panel title={t("presbyteryPage.office")}>
              <DetailList
                items={[
                  { label: t("common.officeAddress"), value: or(presbytery.officeAddress) },
                  { label: t("common.officePhone"), value: or(presbytery.officePhone) },
                  { label: t("common.officeEmail"), value: or(presbytery.officeEmail) },
                ]}
              />
            </Panel>
          </div>

          {presbytery.description && (
            <Panel title={t("common.description")}>
              <p className="max-w-prose whitespace-pre-line text-base text-ink">{presbytery.description}</p>
            </Panel>
          )}

          <Panel flush title={t("presbyteryPage.parishes")}>
            <Toolbar>
              <SearchInput value={parishes.query} onChange={parishes.setQuery} placeholder={t("list.searchParishes")} className="md:w-80" />
            </Toolbar>
            <Table phoneHide={[2, 3, 4]} label={t("presbyteryPage.parishes")}>
              <THead>
                <Th>{t("common.parishName")}</Th>
                <Th>{t("parishes.pastor")}</Th>
                <Th>{t("field.district")}</Th>
                <Th align="right">{t("common.communities")}</Th>
                <Th align="right">{t("common.members")}</Th>
              </THead>
              <TBody>
                {parishes.loading && !parishes.items.length ? (
                  <TableState colSpan={5} loading />
                ) : !parishes.items.length ? (
                  <TableState
                    colSpan={5}
                    empty={parishes.query ? t("common.noResults") : <EmptyState icon={<Church />} title={t("presbyteryPage.noParishesInThisPresbyteryYet")} />}
                  />
                ) : (
                  parishes.items.map((p) => (
                    <Tr key={p.id} onClick={() => router.push(`/parishes/${p.id}`)}>
                      <Td>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-sm text-ink-3">{p.code}</div>
                      </Td>
                      <Td>{p.pastorName || <span className="text-ink-3">{t("parishes.notAssigned")}</span>}</Td>
                      <Td className="text-ink-2">{[p.sector, p.district].filter(Boolean).join(", ") || "—"}</Td>
                      <Td align="right">{fmtNum(p.totalCommunities)}</Td>
                      <Td align="right">{fmtNum(p.totalMembers)}</Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
            <Pagination {...parishes.pager} />
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
