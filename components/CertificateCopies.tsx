"use client";

import { useEffect, useState } from "react";
import { Ban } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Badge, Button, Field, IconButton, Modal, Notice, TBody, THead, Table, TableState, Td, Textarea, Th, Tr } from "@/components/ui";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { fmtDate, t } from "@/lib/i18n";

type Copy = {
  id: string;
  code: string;
  lang: string;
  issuedAt: string;
  issuedByName: string | null;
  checks: number;
  lastCheckedAt: string | null;
  revokedAt: string | null;
  revokedReason: string | null;
  status: "valid" | "outdated" | "revoked";
};

const TONE = { valid: "ok", outdated: "warn", revoked: "bad" } as const;

/**
 * Every printed copy of one certificate, with the code under its QR code. A copy that was lost,
 * stolen or handed to the wrong person can be withdrawn: from then on it checks as not valid.
 */
export function CertificateCopies({
  sacrament,
  canWithdraw,
  onClose,
}: {
  sacrament: { id: string; certificateNumber: string; memberName?: string } | null;
  canWithdraw: boolean;
  onClose: () => void;
}) {
  const { addToast } = useToast();
  const [copies, setCopies] = useState<Copy[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [toWithdraw, setToWithdraw] = useState<Copy | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!sacrament) return;
    setCopies(null);
    setFailed(false);
    api
      .get<Copy[]>(`/sacraments/${sacrament.id}/copies`)
      .then((r) => setCopies(r.data))
      .catch(() => setFailed(true));
  }, [sacrament]);

  const withdraw = async () => {
    if (!sacrament || !toWithdraw) return;
    setSaving(true);
    try {
      const r = await api.post<Copy[]>(`/sacraments/${sacrament.id}/copies/${toWithdraw.id}/revoke`, { reason });
      setCopies(r.data);
      setToWithdraw(null);
      setReason("");
      addToast(t("copies.withdrawn"), "success");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open={!!sacrament && !toWithdraw}
        onClose={onClose}
        title={t("copies.title", { number: sacrament?.certificateNumber ?? "" })}
        description={t("copies.intro", { name: sacrament?.memberName ?? "" })}
        size="lg"
        footer={<Button variant="secondary" onClick={onClose}>{t("common.close")}</Button>}
      >
        <Table label={t("copies.table")}>
          <THead>
            <Th>{t("copies.code")}</Th>
            <Th>{t("copies.printed")}</Th>
            <Th>{t("copies.checks")}</Th>
            <Th>{t("copies.status")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {copies === null || failed || copies.length === 0 ? (
              <TableState colSpan={5} loading={copies === null && !failed} empty={failed ? t("copies.loadFailed") : t("copies.none")} />
            ) : (
              copies.map((c) => (
                <Tr key={c.id}>
                  <Td className="whitespace-nowrap font-mono text-sm">{c.code}</Td>
                  <Td>
                    <span className="whitespace-nowrap">{fmtDate(c.issuedAt)}</span>
                    <span className="block text-sm text-ink-3">
                      {[t(`rules.lang.${c.lang}`), c.issuedByName].filter(Boolean).join(", ")}
                    </span>
                  </Td>
                  <Td className="figures whitespace-nowrap text-ink-2">
                    {c.checks}
                    {c.lastCheckedAt && <span className="block text-sm text-ink-3">{t("copies.lastChecked", { date: fmtDate(c.lastCheckedAt) })}</span>}
                  </Td>
                  <Td>
                    <Badge tone={TONE[c.status]}>{t(`copies.state.${c.status}`)}</Badge>
                    {c.revokedReason && <span className="block text-sm text-ink-3">{c.revokedReason}</span>}
                  </Td>
                  <Td>
                    {canWithdraw && !c.revokedAt && (
                      <IconButton label={t("copies.withdraw")} size="sm" tone="danger" onClick={() => setToWithdraw(c)}>
                        <Ban className="h-4 w-4" />
                      </IconButton>
                    )}
                  </Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
        <p className="mt-4 text-sm text-ink-3">{t("copies.note")}</p>
      </Modal>

      <Modal
        open={!!toWithdraw}
        onClose={() => setToWithdraw(null)}
        title={t("copies.withdrawTitle", { code: toWithdraw?.code ?? "" })}
        description={t("copies.withdrawText")}
        onSubmit={(e) => {
          e.preventDefault();
          withdraw();
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setToWithdraw(null)}>{t("common.discard")}</Button>
            <Button type="submit" variant="danger" loading={saving}>{t("copies.withdraw")}</Button>
          </>
        }
      >
        <Notice tone="warn" className="mb-4">{t("copies.withdrawWarn")}</Notice>
        <Field label={t("copies.reason")}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder={t("copies.reasonHint")} />
        </Field>
      </Modal>
    </>
  );
}
