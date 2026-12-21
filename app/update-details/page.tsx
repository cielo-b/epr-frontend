"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { AuthLayout } from "@/components/AuthLayout";
import { RegisterFields } from "@/components/RegisterFields";
import { Button, Checkbox, Field, FieldGroup, FieldRow, Input, Loading, Notice, Select } from "@/components/ui";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtDate, t } from "@/lib/i18n";
import type { RegisterField } from "@/lib/rules";

type Details = {
  firstName: string;
  lastName: string;
  membershipNumber: string;
  parish: string;
  dateOfBirth: string;
  phone: string;
  email: string;
  address: string;
  sector: string;
  cell: string;
  village: string;
  occupation: string;
  maritalStatus: string;
  consentGiven: boolean;
  smsOptOut: boolean;
  extra: { [k: string]: any };
  fields: RegisterField[];
  expiresAt: string;
};

const EDITABLE = ["phone", "email", "address", "sector", "cell", "village", "occupation", "maritalStatus"] as const;

/**
 * Page a member opens from the link their parish sent by SMS, to check and complete their own
 * details. The key is in the part of the address after "#", which browsers never send to a
 * server or pass on to other sites; the page reads it and removes it from the address bar.
 */
export default function UpdateDetailsPage() {
  const [token, setToken] = useState<string | null>(null);
  const [rec, setRec] = useState<Details | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "bad" | "saved">("loading");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const key = window.location.hash.slice(1) || sessionStorage.getItem("epr-member-form") || "";
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    if (!key) return setState("bad");
    // Kept for this tab only, so reloading the page still works.
    sessionStorage.setItem("epr-member-form", key);
    setToken(key);
    api
      .post<Details>("/member-form/read", { token: key })
      .then((r) => {
        setRec(r.data);
        setState("ready");
      })
      .catch(() => setState("bad"));
  }, []);

  const set = (k: keyof Details) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setRec((r) => (r ? { ...r, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value } : r));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rec || !token) return;
    setSaving(true);
    setError(null);
    try {
      const body: { [k: string]: any } = { token, extra: rec.extra, consentGiven: rec.consentGiven, smsOptOut: rec.smsOptOut };
      for (const k of EDITABLE) body[k] = rec[k] ?? "";
      await api.post("/member-form/save", body);
      sessionStorage.removeItem("epr-member-form");
      setState("saved");
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (state === "loading") return <Loading className="min-h-screen" />;

  if (state === "bad" || !rec) {
    return <AuthLayout title={t("selfForm.badTitle")} description={t("selfForm.badText")}>{null}</AuthLayout>;
  }

  if (state === "saved") {
    return (
      <AuthLayout title={t("selfForm.thanksTitle")} description={t("selfForm.thanksText", { parish: rec.parish })}>
        <CheckCircle2 className="h-10 w-10 text-brand" aria-hidden />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t("selfForm.title", { name: rec.firstName })}
      description={t("selfForm.intro", { parish: rec.parish, date: fmtDate(rec.expiresAt) })}
    >
      <form onSubmit={save} className="flex flex-col gap-6">
        {error && <Notice>{error}</Notice>}
        <FieldGroup title={t("selfForm.onRecord")}>
          <dl className="grid grid-cols-2 gap-3 text-base">
            <div><dt className="text-sm text-ink-2">{t("selfForm.name")}</dt><dd>{rec.firstName} {rec.lastName}</dd></div>
            <div><dt className="text-sm text-ink-2">{t("selfForm.number")}</dt><dd>{rec.membershipNumber}</dd></div>
            <div><dt className="text-sm text-ink-2">{t("entry.dateOfBirth")}</dt><dd>{fmtDate(rec.dateOfBirth)}</dd></div>
            <div><dt className="text-sm text-ink-2">{t("common.parish")}</dt><dd>{rec.parish}</dd></div>
          </dl>
          <p className="text-sm text-ink-3">{t("selfForm.wrongName")}</p>
        </FieldGroup>

        <FieldGroup title={t("selfForm.contact")}>
          <Field label={t("field.phone")}><Input type="tel" inputMode="tel" value={rec.phone} onChange={set("phone")} autoComplete="tel" /></Field>
          <Field label={t("field.email")}><Input type="email" value={rec.email} onChange={set("email")} autoComplete="email" /></Field>
          <Field label={t("selfForm.address")}><Input value={rec.address} onChange={set("address")} /></Field>
          <FieldRow cols={3}>
            <Field label={t("field.sector")}><Input value={rec.sector} onChange={set("sector")} /></Field>
            <Field label={t("field.cell")}><Input value={rec.cell} onChange={set("cell")} /></Field>
            <Field label={t("field.village")}><Input value={rec.village} onChange={set("village")} /></Field>
          </FieldRow>
        </FieldGroup>

        <FieldGroup title={t("selfForm.more")}>
          <Field label={t("selfForm.occupation")}><Input value={rec.occupation} onChange={set("occupation")} /></Field>
          <Field label={t("selfForm.marital")}>
            <Select value={rec.maritalStatus} onChange={set("maritalStatus")}>
              <option value="">{t("rules.choose")}</option>
              {enumOptions("maritalStatus").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
          <RegisterFields fields={rec.fields} value={rec.extra} onChange={(extra) => setRec((r) => (r ? { ...r, extra } : r))} />
        </FieldGroup>

        <FieldGroup title={t("selfForm.choices")}>
          <Checkbox label={t("selfForm.consent")} description={t("selfForm.consentNote")} checked={rec.consentGiven} onChange={set("consentGiven")} />
          <Checkbox label={t("selfForm.noSms")} checked={rec.smsOptOut} onChange={set("smsOptOut")} />
        </FieldGroup>

        <Button type="submit" loading={saving} className="w-full">{t("selfForm.save")}</Button>
      </form>
    </AuthLayout>
  );
}
