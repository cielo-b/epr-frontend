"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, Field, Input, Loading, Notice } from "@/components/ui";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { fmtDate, t, tEnum } from "@/lib/i18n";

type Details = {
  type?: string;
  certificateNumber: string;
  memberName: string;
  spouseName?: string | null;
  date: string;
  parishName?: string | null;
};

type Result = {
  status: "valid" | "outdated" | "revoked" | "withdrawn" | "unknown";
  code?: string;
  printed?: Details;
  current?: Details;
  issuedAt?: string;
  revokedAt?: string | null;
};

/** Sixteen letters and figures, shown in groups of four as on the paper. */
const tidy = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 16)
    .replace(/(.{4})(?=.)/g, "$1-");

function DetailList({ d, issuedAt }: { d: Details; issuedAt?: string }) {
  const rows: [string, string | null | undefined][] = [
    [t("verify.kind"), d.type ? tEnum("sacramentType", d.type) : null],
    [d.spouseName ? t("verify.names") : t("verify.name"), d.spouseName ? `${d.memberName} · ${d.spouseName}` : d.memberName],
    [t("verify.date"), fmtDate(d.date)],
    [t("verify.parish"), d.parishName],
    [t("verify.number"), d.certificateNumber],
    [t("verify.printedOn"), issuedAt ? fmtDate(issuedAt) : null],
  ];
  return (
    <dl className="divide-y divide-line-soft rounded-control border border-line">
      {rows
        .filter(([, v]) => v)
        .map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 px-4 py-2.5">
            <dt className="text-sm text-ink-3">{label}</dt>
            <dd className="text-base text-ink">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/**
 * Public page the QR code on a certificate opens. It tells whoever holds the paper whether it
 * is genuine, and shows what the genuine paper reads so they can compare it word for word.
 */
export default function VerifyPage() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = async (raw: string) => {
    const c = tidy(raw);
    if (c.replace(/-/g, "").length !== 16) {
      setError(t("verify.codeLength"));
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const r = await api.post<Result>("/certificates/check", { code: c });
      setResult(r.data);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const fromQr = window.location.hash.slice(1);
    setStarted(true);
    if (fromQr) {
      setCode(tidy(fromQr));
      check(fromQr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!started) return <Loading className="min-h-screen" />;

  const again = () => {
    setResult(null);
    setCode("");
    window.history.replaceState(null, "", window.location.pathname);
  };

  if (result) {
    const s = result.status;
    const Icon = s === "valid" ? CheckCircle2 : s === "outdated" ? AlertTriangle : XCircle;
    const colour = s === "valid" ? "text-brand" : s === "outdated" ? "text-warn" : "text-bad";
    return (
      <AuthLayout
        title={t(`verify.result.${s}.title`)}
        description={t(`verify.result.${s}.text`, { date: result.revokedAt ? fmtDate(result.revokedAt) : "" })}
        footer={
          <div className="flex flex-col gap-3">
            <p>{t("verify.doubt")}</p>
            <Button variant="secondary" onClick={again}>{t("verify.another")}</Button>
          </div>
        }
      >
        <div className="flex flex-col gap-5">
          <Icon className={`h-10 w-10 ${colour}`} aria-hidden />
          {result.code && <p className="font-mono text-base text-ink-2">{result.code}</p>}
          {result.printed && s !== "unknown" && (
            <>
              {s === "valid" && <Notice tone="ok">{t("verify.compare")}</Notice>}
              <DetailList d={result.printed} issuedAt={result.issuedAt} />
            </>
          )}
          {result.current && (
            <div className="flex flex-col gap-2">
              <p className="text-base font-medium text-ink">{t("verify.nowInRegister")}</p>
              <DetailList d={{ ...result.current, type: result.printed?.type }} />
            </div>
          )}
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t("verify.title")} description={t("verify.intro")}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          check(code);
        }}
        className="flex flex-col gap-5"
      >
        {error && <Notice>{error}</Notice>}
        <Field label={t("verify.code")} hint={t("verify.codeHint")}>
          <Input
            value={code}
            onChange={(e) => setCode(tidy(e.target.value))}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="font-mono"
          />
        </Field>
        <Button type="submit" loading={checking} className="w-full">{t("verify.check")}</Button>
      </form>
    </AuthLayout>
  );
}
