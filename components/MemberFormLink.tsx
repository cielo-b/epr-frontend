"use client";

import { useEffect, useState } from "react";
import { Copy, Send } from "lucide-react";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { fmtDate, t } from "@/lib/i18n";
import { useToast } from "./ToastProvider";
import { Button, Checkbox, Input, Modal, Notice } from "./ui";

type Result = { url: string; expiresAt: string; sent: boolean; smsError?: string };

/**
 * Makes a private link a member can open on their own phone to check and complete their
 * details (phone, address, occupation…), and sends it by SMS when the member has a mobile number.
 */
export function MemberFormLink({
  member,
  onClose,
}: {
  member: { id: string; firstName: string; lastName: string; phone?: string } | null;
  onClose: () => void;
}) {
  const { addToast } = useToast();
  const [send, setSend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    setResult(null);
    setSend(!!member?.phone);
  }, [member]);

  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setBusy(true);
    try {
      const { data } = await api.post<Result>(`/members/${member.id}/form-link`, { send });
      setResult(data);
      if (data.sent) addToast(t("selfForm.smsSent"), "success");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.url);
      addToast(t("selfForm.copied"), "success");
    } catch {
      /* the link stays visible to copy by hand */
    }
  };

  const smsProblem = result && !result.sent && send
    ? result.smsError === "no_mobile"
      ? t("selfForm.noMobile")
      : result.smsError === "opted_out"
        ? t("selfForm.optedOut")
        : t("selfForm.smsFailed")
    : null;

  return (
    <Modal
      open={!!member}
      onClose={onClose}
      title={t("selfForm.sendLink")}
      description={member ? `${member.firstName} ${member.lastName}` : undefined}
      onSubmit={result ? undefined : make}
      footer={
        result ? (
          <Button onClick={onClose}>{t("common.close")}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>{t("common.discard")}</Button>
            <Button type="submit" loading={busy} icon={<Send className="h-4 w-4" />}>{t("selfForm.makeLink")}</Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-3">
          {smsProblem && <Notice tone="warn">{smsProblem}</Notice>}
          <p className="text-ink-2">{t("selfForm.linkReady", { date: fmtDate(result.expiresAt) })}</p>
          <div className="flex gap-2">
            <Input readOnly value={result.url} onFocus={(e) => e.currentTarget.select()} aria-label={t("selfForm.link")} />
            <Button variant="secondary" icon={<Copy className="h-4 w-4" />} onClick={copy}>{t("selfForm.copy")}</Button>
          </div>
          <p className="text-sm text-ink-3">{t("selfForm.linkPrivate")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-ink-2">{t("selfForm.explain")}</p>
          <Checkbox
            label={t("selfForm.sendBySms")}
            description={member?.phone ? member.phone : t("selfForm.noPhoneOnRecord")}
            checked={send}
            disabled={!member?.phone}
            onChange={(e) => setSend(e.target.checked)}
          />
        </div>
      )}
    </Modal>
  );
}
