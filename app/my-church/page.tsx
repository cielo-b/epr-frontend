"use client";

import { useCallback, useEffect, useState } from "react";
import { FileDown, FileText, Contact, Coins, Pencil, Printer } from "lucide-react";
import { GiveDialog } from "@/components/finance/GiveDialog";
import { MyDataPanel } from "@/components/privacy/MyDataPanel";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, Checkbox, IconButton, DetailList, EmptyState, Field, FieldGroup, FieldRow, Input, Loading, Modal, Panel, TBody, THead, Table, TableState, Td, Th, statusTone,
} from "@/components/ui";
import api from "@/lib/api";
import { apiError } from "@/lib/forms";
import { downloadFile } from "@/lib/files";
import { fmtDate, fmtMoney, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";

type Record = {
  member: {
    membershipNumber: string; firstName: string; middleName?: string; lastName: string; dateOfBirth?: string; gender?: string;
    smsOptOut?: boolean;
    phone?: string; email?: string; address?: string; sector?: string; cell?: string; village?: string; maritalStatus?: string;
    occupation?: string; employer?: string; membershipDate?: string; status: string;
    baptismDate?: string; baptismParish?: string; confirmationDate?: string; confirmationParish?: string; marriageDate?: string; marriageParish?: string;
    parish?: { name: string } | null; community?: { name: string } | null;
  };
  sacraments: { id: string; certificateNumber: string; type: string; date: string; location?: string; clergyName?: string }[];
  giving: { year: number; total: number; count: number }[];
};
type Statement = {
  year: number;
  member: { name: string; membershipNumber: string; parish: string | null };
  items: { id: string; receiptNumber: string; date: string; type: string; fund?: string; amount: number; currency: string; paymentMethod?: string }[];
  total: number;
  issuedAt: string;
};

const CONTACT = ["phone", "email", "address", "sector", "cell", "village", "occupation", "employer"] as const;
type Contact = { [K in (typeof CONTACT)[number]]: string };

const placeAndDate = (date?: string, place?: string) => (date ? [fmtDate(date), place].filter(Boolean).join(", ") : null);

/** A member's own record: what the parish holds about them, their sacraments and their giving. */
export default function MyChurchPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [data, setData] = useState<Record | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Contact | null>(null);
  const [saving, setSaving] = useState(false);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [giving, setGiving] = useState<{ enabled: boolean; test: boolean } | null>(null);
  const [giveOpen, setGiveOpen] = useState(false);
  useEffect(() => {
    api.get("/me/member/giving").then((r) => setGiving(r.data)).catch(() => setGiving(null));
  }, []);

  const load = useCallback(() => {
    api.get<Record>("/me/member").then((r) => setData(r.data)).catch(() => setMissing(true));
  }, []);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const openEdit = () => {
    if (!data) return;
    setForm(Object.fromEntries(CONTACT.map((k) => [k, (data.member as any)[k] ?? ""])) as Contact);
    setEditing(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || undefined]));
      const r = await api.patch<Record>("/me/member", body);
      setData(r.data);
      setEditing(false);
      addToast(t("myRecord.saved"), "success");
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };
  const openStatement = async (year: number) => {
    try {
      setStatement((await api.get<Statement>("/me/member/statement", { params: { year } })).data);
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  if (!user) return null;
  const m = data?.member;
  const set = (k: keyof Contact) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <AppShell
      title={m ? [m.firstName, m.middleName, m.lastName].filter(Boolean).join(" ") : t("myRecord.title")}
      subtitle={m ? [m.membershipNumber, m.parish?.name, m.community?.name].filter(Boolean).join(" · ") : t("myRecord.subtitle")}
      actions={m && <Badge tone={statusTone(m.status)}>{tEnum("memberStatus", m.status)}</Badge>}
    >
      {missing ? (
        <Panel>
          <EmptyState icon={<Contact />} title={t("myRecord.notLinked")} description={t("myRecord.notLinkedHint")} />
        </Panel>
      ) : !m || !data ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-6">
          <Panel
            title={t("myRecord.contact")}
            description={t("myRecord.contactHint")}
            actions={<Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={openEdit}>{t("myRecord.correct")}</Button>}
          >
            <DetailList
              cols={3}
              items={[
                { label: t("field.phone"), value: m.phone },
                { label: t("field.email"), value: m.email },
                { label: t("myRecord.home"), value: [m.village, m.cell, m.sector].filter(Boolean).join(", ") || m.address },
                { label: t("myRecord.work"), value: [m.occupation, m.employer].filter(Boolean).join(", ") || null },
              ]}
            />
            <Checkbox
              className="mt-4"
              label={t("myRecord.smsOn")}
              description={t("myRecord.smsOnHint")}
              checked={!m.smsOptOut}
              onChange={async (e) => {
                try {
                  setData((await api.patch<Record>("/me/member", { smsOptOut: !e.target.checked })).data);
                  addToast(e.target.checked ? t("myRecord.smsResumed") : t("myRecord.smsStopped"), "success");
                } catch (err) {
                  addToast(apiError(err), "error");
                }
              }}
            />
          </Panel>

          <Panel title={t("myRecord.churchLife")} description={t("myRecord.churchLifeHint")}>
            <DetailList
              cols={3}
              items={[
                { label: t("myRecord.born"), value: m.dateOfBirth ? fmtDate(m.dateOfBirth) : null },
                { label: t("myRecord.memberSince"), value: m.membershipDate ? fmtDate(m.membershipDate) : null },
                { label: t("myRecord.maritalStatus"), value: m.maritalStatus ? tEnum("maritalStatus", m.maritalStatus) : null },
                { label: tEnum("sacramentType", "baptism"), value: placeAndDate(m.baptismDate, m.baptismParish) },
                { label: tEnum("sacramentType", "confirmation"), value: placeAndDate(m.confirmationDate, m.confirmationParish) },
                { label: tEnum("sacramentType", "marriage"), value: placeAndDate(m.marriageDate, m.marriageParish) },
              ]}
            />
          </Panel>

          <Panel flush title={t("myRecord.certificates")}>
            <Table phoneHide={[3, 4]} label={t("myRecord.certificates")}>
              <THead>
                <Th>{t("myRecord.sacrament")}</Th>
                <Th>{t("myRecord.date")}</Th>
                <Th>{t("myRecord.place")}</Th>
                <Th>{t("myRecord.minister")}</Th>
                <Th>{t("myRecord.certificate")}</Th>
              </THead>
              <TBody>
                {!data.sacraments.length ? (
                  <TableState colSpan={5} empty={t("myRecord.noCertificates")} />
                ) : (
                  data.sacraments.map((s) => (
                    <tr key={s.id} className="border-t border-line">
                      <Td className="font-medium">{tEnum("sacramentType", s.type)}</Td>
                      <Td>{fmtDate(s.date)}</Td>
                      <Td className="text-ink-2">{s.location || "—"}</Td>
                      <Td className="text-ink-2">{s.clergyName || "—"}</Td>
                      <Td className="text-ink-2">{s.certificateNumber}</Td>
                    </tr>
                  ))
                )}
              </TBody>
            </Table>
          </Panel>

          <Panel
            flush
            title={t("myRecord.giving")}
            description={t("myRecord.givingHint")}
            actions={giving?.enabled && <Button icon={<Coins className="h-4 w-4" />} onClick={() => setGiveOpen(true)}>{t("give.title")}</Button>}
          >
            <Table label={t("myRecord.giving")}>
              <THead>
                <Th>{t("myRecord.year")}</Th>
                <Th align="right">{t("myRecord.gifts")}</Th>
                <Th align="right">{t("myRecord.total")}</Th>
                <Th><span className="sr-only">{t("common.actions")}</span></Th>
              </THead>
              <TBody>
                {!data.giving.length ? (
                  <TableState colSpan={4} empty={t("myRecord.noGifts")} />
                ) : (
                  data.giving.map((g) => (
                    <tr key={g.year} className="border-t border-line">
                      <Td className="font-medium">{g.year}</Td>
                      <Td align="right">{fmtNum(g.count)}</Td>
                      <Td align="right">{fmtMoney(g.total)}</Td>
                      <Td align="right">
                        <Button variant="ghost" size="sm" icon={<FileText className="h-4 w-4" />} onClick={() => openStatement(g.year)}>
                          {t("myRecord.statement")}
                        </Button>
                      </Td>
                    </tr>
                  ))
                )}
              </TBody>
            </Table>
          </Panel>
          <MyDataPanel />
        </div>
      )}
      {missing && (
        <div className="mt-6">
          <MyDataPanel />
        </div>
      )}

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={t("myRecord.correct")}
        description={t("myRecord.correctHint")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("myRecord.save")}</Button>
          </>
        }
      >
        {form && (
          <div className="flex flex-col gap-6">
            <FieldGroup title={t("myRecord.contact")}>
              <FieldRow>
                <Field label={t("field.phone")}><Input type="tel" value={form.phone} onChange={set("phone")} placeholder="+250 7…" /></Field>
                <Field label={t("field.email")}><Input type="email" value={form.email} onChange={set("email")} /></Field>
              </FieldRow>
            </FieldGroup>
            <FieldGroup title={t("myRecord.home")}>
              <FieldRow cols={3}>
                <Field label={t("field.sector")}><Input value={form.sector} onChange={set("sector")} /></Field>
                <Field label={t("field.cell")}><Input value={form.cell} onChange={set("cell")} /></Field>
                <Field label={t("field.village")}><Input value={form.village} onChange={set("village")} /></Field>
              </FieldRow>
              <Field label={t("myRecord.address")}><Input value={form.address} onChange={set("address")} /></Field>
            </FieldGroup>
            <FieldGroup title={t("myRecord.work")}>
              <FieldRow>
                <Field label={t("myRecord.occupation")}><Input value={form.occupation} onChange={set("occupation")} /></Field>
                <Field label={t("myRecord.employer")}><Input value={form.employer} onChange={set("employer")} /></Field>
              </FieldRow>
            </FieldGroup>
          </div>
        )}
      </Modal>

      <Modal
        open={!!statement}
        onClose={() => setStatement(null)}
        title={statement ? t("myRecord.statementTitle", { 0: statement.year }) : ""}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setStatement(null)}>{t("common.close")}</Button>
            <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>{t("myRecord.print")}</Button>
            <Button
              icon={<FileDown className="h-4 w-4" />}
              onClick={() =>
                statement &&
                downloadFile(`/me/member/statement.pdf?year=${statement.year}`, `statement-${statement.year}.pdf`).catch((err) => addToast(apiError(err), "error"))
              }
            >
              {t("downloads.downloadPdf")}
            </Button>
          </>
        }
      >
        {statement && (
          <div className="print-area flex flex-col gap-4">
            <div>
              <div className="hidden font-serif text-xl print:block">{t("myRecord.statementTitle", { 0: statement.year })}</div>
              <div className="text-ink-2">
                {statement.member.name} · {statement.member.membershipNumber}
                {statement.member.parish && <> · {statement.member.parish}</>}
              </div>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="text-ink-2">
                <tr>
                  <th className="py-2 font-normal">{t("myRecord.date")}</th>
                  <th className="py-2 font-normal">{t("myRecord.receipt")}</th>
                  <th className="py-2 font-normal">{t("myRecord.kind")}</th>
                  <th className="py-2 text-right font-normal">{t("myRecord.amount")}</th>
                  <th className="print:hidden"><span className="sr-only">{t("downloads.receipt")}</span></th>
                </tr>
              </thead>
              <tbody>
                {statement.items.map((g) => (
                  <tr key={g.id} className="border-t border-line">
                    <td className="py-2">{fmtDate(g.date)}</td>
                    <td className="py-2">{g.receiptNumber}</td>
                    <td className="py-2">{tEnum("contributionType", g.type)}{g.fund ? `, ${g.fund}` : ""}</td>
                    <td className="py-2 text-right tabular-nums">{fmtMoney(g.amount, g.currency)}</td>
                    <td className="w-10 py-1 text-right print:hidden">
                      <IconButton
                        label={t("downloads.receipt")}
                        size="sm"
                        onClick={() => downloadFile(`/me/member/gifts/${g.id}/receipt.pdf`, `receipt-${g.receiptNumber}.pdf`).catch((err) => addToast(apiError(err), "error"))}
                      >
                        <FileDown className="h-4 w-4" />
                      </IconButton>
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-ink font-medium">
                  <td className="py-2" colSpan={3}>{t("myRecord.total")}</td>
                  <td className="py-2 text-right tabular-nums">{fmtMoney(statement.total)}</td>
                  <td className="print:hidden" />
                </tr>
              </tbody>
            </table>
            <p className="text-sm text-ink-2">{t("myRecord.issuedOn", { 0: fmtDate(statement.issuedAt) })}</p>
          </div>
        )}
      </Modal>
      <GiveDialog open={giveOpen} mode="self" defaultPhone={m?.phone ?? ""} test={giving?.test} onClose={() => setGiveOpen(false)} onDone={load} />
    </AppShell>
  );
}
