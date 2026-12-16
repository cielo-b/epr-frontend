"use client";

import { useEffect, useState } from "react";
import { FileDown, Smartphone } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { GiveDialog } from "@/components/finance/GiveDialog";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, EmptyState, IconButton, Notice, Pagination, Panel, SearchInput, Segmented, TBody, THead, Table, TableState, Td, Th, Toolbar, Tr, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { fmtDate, fmtMoney, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";

type Payment = {
  id: string;
  code: string;
  status: "pending" | "succeeded" | "failed" | "expired";
  amount: number;
  type: string;
  phone: string;
  payerName?: string | null;
  failureReason?: string | null;
  contributionId?: string | null;
  createdAt: string;
  parish?: { name: string } | null;
  presbytery?: { name: string } | null;
};
const TONE = { pending: "warn", succeeded: "ok", failed: "bad", expired: "neutral" } as const;

/** Gifts asked for and paid by mobile money. */
export default function PaymentsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [status, setStatus] = useState("");
  const [provider, setProvider] = useState<{ enabled: boolean; test: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const list = usePagedList<Payment>("/payments", { enabled: !!user, filters: { status: status || undefined } });

  useEffect(() => {
    if (user) api.get("/payments/provider").then((r) => setProvider(r.data)).catch(() => undefined);
  }, [user]);

  if (!user) return null;
  const canAsk = authService.can("CONTRIBUTIONS", "CREATE") && provider?.enabled;

  return (
    <AppShell
      title={t("payments.title")}
      subtitle={t("payments.subtitle")}
      actions={canAsk && <Button icon={<Smartphone className="h-4 w-4" />} onClick={() => setAsking(true)}>{t("give.requestTitle")}</Button>}
    >
      {provider && !provider.enabled && <Notice tone="info" className="mb-4">{t("payments.off")}</Notice>}
      {provider?.test && <Notice tone="warn" className="mb-4">{t("give.testMode")}</Notice>}
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("payments.search")} className="md:w-72" />
          <Segmented
            label={t("payments.status")}
            value={status}
            onChange={setStatus}
            items={[
              { value: "", label: t("payments.all") },
              { value: "succeeded", label: t("payments.stSucceeded") },
              { value: "pending", label: t("payments.stPending") },
              { value: "failed", label: t("payments.stFailed") },
            ]}
          />
        </Toolbar>
        <Table phoneHide={[2, 3, 4, 5, 7]} label={t("payments.title")}>
          <THead>
            <Th>{t("payments.reference")}</Th>
            <Th>{t("payments.giver")}</Th>
            <Th>{t("payments.kind")}</Th>
            <Th>{t("payments.unit")}</Th>
            <Th>{t("payments.when")}</Th>
            <Th align="right">{t("payments.amount")}</Th>
            <Th>{t("payments.status")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={8} loading />
            ) : !list.items.length ? (
              <TableState colSpan={8} empty={list.query || status ? t("common.noResults") : <EmptyState icon={<Smartphone />} title={t("payments.empty")} description={t("payments.emptyHint")} />} />
            ) : (
              list.items.map((p) => (
                <Tr key={p.id}>
                  <Td className="font-medium tabular-nums">
                    {p.code}
                    <PhoneOnly className="font-normal"><span>{p.payerName || p.phone}</span><span>{fmtDate(p.createdAt)}</span></PhoneOnly>
                    <PhoneOnly className="font-normal"><Badge tone={TONE[p.status]}>{t(`payments.st${p.status[0].toUpperCase()}${p.status.slice(1)}`)}</Badge></PhoneOnly>
                  </Td>
                  <Td>
                    <div>{p.payerName || "—"}</div>
                    <div className="text-sm text-ink-2 tabular-nums">{p.phone}</div>
                  </Td>
                  <Td>{tEnum("contributionType", p.type)}</Td>
                  <Td className="text-ink-2">{p.parish?.name ?? (p.presbytery ? t("finance.presbyteryOffice", { 0: p.presbytery.name }) : t("finance.synodOffice"))}</Td>
                  <Td className="text-ink-2">{fmtDate(p.createdAt)}</Td>
                  <Td align="right" className="tabular-nums">{fmtMoney(p.amount)}</Td>
                  <Td>
                    <Badge tone={TONE[p.status]}>{t(`payments.st${p.status[0].toUpperCase()}${p.status.slice(1)}`)}</Badge>
                    {p.failureReason && p.status !== "succeeded" && <div className="mt-1 max-w-[16rem] text-sm text-ink-2">{p.failureReason}</div>}
                  </Td>
                  <Td align="right">
                    {p.contributionId && (
                      <IconButton
                        label={t("downloads.receipt")}
                        size="sm"
                        onClick={() => downloadFile(`/contributions/${p.contributionId}/receipt.pdf`, `receipt-${p.code}.pdf`).catch((err) => addToast(apiError(err), "error"))}
                      >
                        <FileDown className="h-4 w-4" />
                      </IconButton>
                    )}
                  </Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
        <Pagination {...list.pager} />
      </Panel>
      <GiveDialog open={asking} mode="staff" test={provider?.test} onClose={() => setAsking(false)} onDone={list.reload} />
    </AppShell>
  );
}
