"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Smartphone, XCircle } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Button, Field, FieldRow, Input, Modal, Notice, RecordPicker, Segmented, Select, Spinner } from "@/components/ui";
import api from "@/lib/api";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtMoney, t } from "@/lib/i18n";

type Payment = { id: string; code: string; status: "pending" | "succeeded" | "failed" | "expired"; amount: number; phone: string; failureReason?: string | null; receiptNumber?: string | null; contributionId?: string | null };
type MemberRow = { id: string; firstName: string; lastName: string; phone?: string; membershipNumber?: string; parishId: string; parish?: { name: string } };

/**
 * Give from a phone. "self": a member gives to their own parish. "staff": a
 * treasurer sends the approval prompt to a giver's phone. The dialog follows
 * the payment until the payer approves or declines.
 */
export function GiveDialog({
  open,
  mode,
  defaultPhone = "",
  test = false,
  onClose,
  onDone,
}: {
  open: boolean;
  mode: "self" | "staff";
  defaultPhone?: string;
  test?: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { addToast } = useToast();
  const [form, setForm] = useState({ amount: "", type: "offering", phone: defaultPhone, purpose: "", memberId: "", payerName: "" });
  const [giver, setGiver] = useState<"member" | "other">("member");
  const [memberLabel, setMemberLabel] = useState("");
  const [sending, setSending] = useState(false);
  const [payment, setPayment] = useState<Payment | null>(null);
  const poll = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!open) return;
    setForm({ amount: "", type: "offering", phone: defaultPhone, purpose: "", memberId: "", payerName: "" });
    setPayment(null);
    setMemberLabel("");
  }, [open, defaultPhone]);
  useEffect(() => () => clearTimeout(poll.current), []);

  const statusPath = (id: string) => (mode === "self" ? `/me/member/give/${id}` : `/payments/${id}`);
  const follow = (id: string) => {
    poll.current = setTimeout(async () => {
      try {
        const p = (await api.get<Payment>(statusPath(id))).data;
        setPayment(p);
        if (p.status === "pending") follow(id);
        else onDone?.();
      } catch {
        follow(id);
      }
    }, 2000);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const body: Record<string, unknown> = { amount: Number(form.amount), type: form.type, phone: form.phone, purpose: form.purpose || undefined };
      if (mode === "staff") {
        if (giver === "member" && form.memberId) body.memberId = form.memberId;
        if (giver === "other") body.payerName = form.payerName;
      }
      const p = (await api.post<Payment>(mode === "self" ? "/me/member/give" : "/payments", body)).data;
      setPayment(p);
      if (p.status === "pending") follow(p.id);
      else onDone?.();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSending(false);
    }
  };

  const close = () => {
    clearTimeout(poll.current);
    onClose();
  };

  const receipt = () =>
    payment?.contributionId &&
    downloadFile(mode === "self" ? `/me/member/gifts/${payment.contributionId}/receipt.pdf` : `/contributions/${payment.contributionId}/receipt.pdf`, `receipt-${payment.receiptNumber}.pdf`).catch((err) =>
      addToast(apiError(err), "error"),
    );

  if (payment) {
    const done = payment.status === "succeeded";
    const waiting = payment.status === "pending";
    return (
      <Modal
        open={open}
        onClose={close}
        title={waiting ? t("give.waitingTitle") : done ? t("give.thanksTitle") : t("give.failedTitle")}
        footer={
          waiting ? (
            <Button variant="secondary" onClick={close}>{t("give.closeAndWait")}</Button>
          ) : (
            <>
              {!done && <Button variant="secondary" onClick={() => setPayment(null)}>{t("give.tryAgain")}</Button>}
              {done && payment.contributionId && <Button variant="secondary" onClick={receipt}>{t("downloads.receipt")}</Button>}
              <Button onClick={close}>{t("common.close")}</Button>
            </>
          )
        }
      >
        <div className="flex items-start gap-4">
          <div className="mt-0.5 shrink-0">
            {waiting ? <Spinner className="h-6 w-6 text-brand" /> : done ? <CheckCircle2 className="h-6 w-6 text-brand" /> : <XCircle className="h-6 w-6 text-bad" />}
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-lg font-medium tabular-nums">{fmtMoney(payment.amount)}</p>
            <p className="text-ink-2">
              {waiting
                ? t(mode === "self" ? "give.approveOnPhone" : "give.payerApproves", { 0: payment.phone })
                : done
                  ? t("give.received", { 0: payment.receiptNumber ?? payment.code })
                  : payment.failureReason || t("give.notPaid")}
            </p>
            <p className="text-sm text-ink-3">{t("give.reference", { 0: payment.code })}</p>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={mode === "self" ? t("give.title") : t("give.requestTitle")}
      description={mode === "self" ? t("give.hint") : t("give.requestHint")}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={close}>{t("common.discard")}</Button>
          <Button type="submit" loading={sending} icon={<Smartphone className="h-4 w-4" />}>
            {mode === "self" ? t("give.send") : t("give.sendPrompt")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {test && <Notice tone="warn">{t("give.testMode")}</Notice>}
        {mode === "staff" && (
          <>
            <Segmented
              label={t("give.whoGives")}
              value={giver}
              onChange={(v) => setGiver(v as "member" | "other")}
              items={[
                { value: "member", label: t("give.aMember") },
                { value: "other", label: t("give.someoneElse") },
              ]}
            />
            {giver === "member" ? (
              <Field label={t("common.member")} required>
                <RecordPicker<MemberRow>
                  path="/members"
                  value={form.memberId}
                  selectedLabel={memberLabel}
                  required
                  onChange={(id, row) => {
                    setForm((f) => ({ ...f, memberId: id, phone: row?.phone || f.phone }));
                    setMemberLabel(row ? `${row.firstName} ${row.lastName}` : "");
                  }}
                  label={(m) => `${m.firstName} ${m.lastName}`}
                  detail={(m) => [m.membershipNumber, m.parish?.name].filter(Boolean).join(", ")}
                />
              </Field>
            ) : (
              <Field label={t("give.payerName")} required>
                <Input value={form.payerName} onChange={(e) => setForm((f) => ({ ...f, payerName: e.target.value }))} required maxLength={120} />
              </Field>
            )}
          </>
        )}
        <FieldRow>
          <Field label={t("give.kind")} required>
            <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              {enumOptions("contributionType")
                .filter((o) => o.value !== "partner_grant")
                .map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
            </Select>
          </Field>
          <Field label={t("give.amount")} required hint={t("give.amountHint")}>
            <Input type="number" inputMode="numeric" min={100} max={5000000} step={1} value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />
          </Field>
        </FieldRow>
        <Field label={t("give.phone")} required hint={t("give.phoneHint")}>
          <Input type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} required placeholder="0788 123 456" />
        </Field>
        <Field label={t("give.purpose")}>
          <Input value={form.purpose} onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))} maxLength={200} />
        </Field>
      </div>
    </Modal>
  );
}
