"use client";

import { useEffect, useMemo, useState } from "react";
import { Megaphone, Send } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge, Button, Checkbox, ConfirmDialog, DetailList, EmptyState, Field, FieldRow, Modal, Notice, Pagination, Panel, SearchInput, SearchSelect, Segmented, Select, TBody, THead, Table, TableState, Td, Textarea, Th, Toolbar, Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { fmtDate, fmtNum, t } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { useCommunities, usePlaces } from "@/lib/usePlaces";

type Level = "synod" | "presbytery" | "parish" | "community";
type Audience = "members" | "accounts" | "both";
type Broadcast = {
  id: string; code: string; targetType: Level; targetName: string; audience: Audience; sms: boolean; inApp: boolean; text: string; segments: number;
  status: "sending" | "sent" | "failed"; recipients: number; delivered: number; failed: number; notified: number; sentByName?: string; createdAt: string;
  failures?: { id: string; name?: string; phone: string; error?: string }[];
};
type Reach = { phones: number; accounts: number; noPhone: number; optedOut: number; segments: number; messages: number; sms: { enabled: boolean; test: boolean } };

/** GSM-7 fits 160 characters per text (153 when split); other characters, 70 (67). */
const GSM = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
function textsFor(s: string) {
  const gsm = GSM.test(s);
  const one = gsm ? 160 : 70;
  const many = gsm ? 153 : 67;
  const n = s.length <= one ? 1 : Math.ceil(s.length / many);
  return { n, left: (n === 1 ? one : n * many) - s.length, gsm };
}

const toName = (b: Pick<Broadcast, "targetType" | "targetName">) => (b.targetType === "synod" ? t("announce.wholeChurch") : b.targetName);

/** Announcements to everyone in a presbytery, parish or community, by text message and in the app. */
export default function AnnouncementsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const list = usePagedList<Broadcast>("/broadcasts", { enabled: !!user });
  const places = usePlaces(!!user);
  const [composing, setComposing] = useState(false);
  const [level, setLevel] = useState<Level>("parish");
  const [presbyteryId, setPresbyteryId] = useState("");
  const [parishId, setParishId] = useState("");
  const [communityId, setCommunityId] = useState("");
  const [audience, setAudience] = useState<Audience>("members");
  const [sms, setSms] = useState(true);
  const [inApp, setInApp] = useState(false);
  const [text, setText] = useState("");
  const [reach, setReach] = useState<Reach | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState<Broadcast | null>(null);
  const communities = useCommunities(level === "community" ? parishId : undefined);

  const synod = !!user && (user.role === "SUPERADMIN" || user.role.startsWith("CHURCH_"));
  const levels = useMemo(() => {
    const r = user?.role ?? "";
    const out: Level[] = [];
    if (synod) out.push("synod");
    if (synod || r.startsWith("PRESBYTERY_")) out.push("presbytery");
    if (!r.startsWith("COMMUNITY_")) out.push("parish");
    out.push("community");
    return out;
  }, [user, synod]);

  // Units held by one-unit users are filled in for them.
  useEffect(() => {
    if (!composing) return;
    if (places.presbyteryOptions.length === 1) setPresbyteryId(places.presbyteryOptions[0].value);
    const ps = places.parishOptions(presbyteryId || undefined);
    if (ps.length === 1) setParishId(ps[0].value);
    if (communities.length === 1) setCommunityId(communities[0].value);
  }, [composing, places, presbyteryId, communities]);

  const targetId = level === "presbytery" ? presbyteryId : level === "parish" ? parishId : level === "community" ? communityId : "";
  const ready = level === "synod" || !!targetId;

  useEffect(() => {
    if (!composing || !ready) return setReach(null);
    const timer = setTimeout(() => {
      api
        .post<Reach>("/broadcasts/preview", { targetType: level, targetId: targetId || undefined, audience, text: text || undefined })
        .then((r) => setReach(r.data))
        .catch(() => setReach(null));
    }, 300);
    return () => clearTimeout(timer);
  }, [composing, ready, level, targetId, audience, text]);

  useEffect(() => {
    if (reach && !reach.sms.enabled) setSms(false);
  }, [reach]);
  useEffect(() => {
    if (audience === "members") setInApp(false);
  }, [audience]);

  if (!user) return null;
  const canSend = authService.can("MESSAGES", "CREATE");
  const count = textsFor(text);

  const openComposer = () => {
    setText("");
    setAudience("members");
    setSms(true);
    setInApp(false);
    setLevel(levels.includes("parish") ? "parish" : levels[0]);
    setComposing(true);
  };
  const send = async () => {
    setSending(true);
    try {
      await api.post("/broadcasts", { targetType: level, targetId: targetId || undefined, audience, sms, inApp, text });
      addToast(t("announce.sent"), "success");
      setConfirming(false);
      setComposing(false);
      list.reload();
      setTimeout(list.reload, 3000);
    } catch (err) {
      addToast(apiError(err), "error");
      setConfirming(false);
    } finally {
      setSending(false);
    }
  };
  const openOne = async (b: Broadcast) => {
    setOpen(b);
    try {
      setOpen((await api.get<Broadcast>(`/broadcasts/${b.id}`)).data);
    } catch {
      /* keep the row */
    }
  };

  const nobody = reach && (sms ? reach.phones : 0) + (inApp ? reach.accounts : 0) === 0;

  return (
    <AppShell
      title={t("announce.title")}
      subtitle={t("announce.subtitle")}
      actions={canSend && <Button icon={<Megaphone className="h-4 w-4" />} onClick={openComposer}>{t("announce.new")}</Button>}
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("announce.search")} className="md:w-72" />
        </Toolbar>
        <Table phoneHide={[2, 3, 4]} label={t("announce.title")}>
          <THead>
            <Th>{t("announce.message")}</Th>
            <Th>{t("announce.to")}</Th>
            <Th>{t("announce.by")}</Th>
            <Th align="right">{t("announce.reached")}</Th>
            <Th>{t("announce.status")}</Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={5} loading />
            ) : !list.items.length ? (
              <TableState colSpan={5} empty={list.query ? t("common.noResults") : <EmptyState icon={<Megaphone />} title={t("announce.empty")} description={canSend ? t("announce.emptyHint") : undefined} />} />
            ) : (
              list.items.map((b) => (
                <Tr key={b.id} onClick={() => openOne(b)}>
                  <Td>
                    <div className="line-clamp-2 max-w-md">{b.text}</div>
                    <div className="text-sm text-ink-3 tabular-nums">{b.code}</div>
                  </Td>
                  <Td>
                    <div>{toName(b)}</div>
                    <div className="text-sm text-ink-2">{t(`announce.aud${b.audience[0].toUpperCase()}${b.audience.slice(1)}`)}</div>
                  </Td>
                  <Td>
                    <div>{b.sentByName}</div>
                    <div className="text-sm text-ink-2">{fmtDate(b.createdAt)}</div>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {b.sms && <div>{t("announce.textsDelivered", { 0: fmtNum(b.delivered), 1: fmtNum(b.recipients) })}</div>}
                    {b.inApp && <div className="text-sm text-ink-2">{t("announce.inAppCount", { 0: fmtNum(b.notified) })}</div>}
                  </Td>
                  <Td>
                    <Badge tone={b.status === "sent" ? (b.failed ? "warn" : "ok") : b.status === "failed" ? "bad" : "neutral"}>
                      {b.status === "sending" ? t("announce.stSending") : b.status === "failed" ? t("announce.stFailed") : b.failed ? t("announce.stSomeFailed", { 0: b.failed }) : t("announce.stSent")}
                    </Badge>
                  </Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
        <Pagination {...list.pager} />
      </Panel>

      <Modal
        open={composing}
        onClose={() => setComposing(false)}
        title={t("announce.new")}
        size="lg"
        onSubmit={(e) => {
          e.preventDefault();
          setConfirming(true);
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setComposing(false)}>{t("common.discard")}</Button>
            <Button type="submit" icon={<Send className="h-4 w-4" />} disabled={!ready || !text.trim() || (!sms && !inApp) || !!nobody}>{t("announce.review")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {reach?.sms.test && sms && <Notice tone="warn">{t("announce.testMode")}</Notice>}
          {reach && !reach.sms.enabled && <Notice tone="info">{t("announce.smsOff")}</Notice>}
          <FieldRow>
            <Field label={t("announce.sendTo")}>
              <Select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                {levels.map((l) => (
                  <option key={l} value={l}>{t(`announce.lvl${l[0].toUpperCase()}${l.slice(1)}`)}</option>
                ))}
              </Select>
            </Field>
            {level !== "synod" && (level === "presbytery" || places.manyPresbyteries) && (
              <Field label={t("common.presbytery")} required={level === "presbytery"}>
                <SearchSelect
                  value={presbyteryId}
                  onChange={(v) => {
                    setPresbyteryId(v);
                    setParishId("");
                    setCommunityId("");
                  }}
                  options={places.presbyteryOptions}
                  emptyLabel={level === "presbytery" ? undefined : t("list.allPresbyteries")}
                  placeholder={t("announce.choose")}
                />
              </Field>
            )}
          </FieldRow>
          {(level === "parish" || level === "community") && (
            <FieldRow>
              <Field label={t("common.parish")} required={level === "parish"}>
                <SearchSelect
                  value={parishId}
                  onChange={(v) => {
                    setParishId(v);
                    setCommunityId("");
                  }}
                  options={places.parishOptions(presbyteryId || undefined)}
                  placeholder={t("announce.choose")}
                />
              </Field>
              {level === "community" && (
                <Field label={t("common.community")} required>
                  <SearchSelect value={communityId} onChange={setCommunityId} options={communities} placeholder={t("announce.choose")} disabled={!parishId} />
                </Field>
              )}
            </FieldRow>
          )}
          <Segmented
            label={t("announce.who")}
            value={audience}
            onChange={(v) => setAudience(v as Audience)}
            items={[
              { value: "members", label: t("announce.audMembers") },
              { value: "accounts", label: t("announce.audAccounts") },
              { value: "both", label: t("announce.audBoth") },
            ]}
          />
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Checkbox label={t("announce.bySms")} checked={sms} disabled={reach ? !reach.sms.enabled : false} onChange={(e) => setSms(e.target.checked)} />
            <Checkbox label={t("announce.byApp")} checked={inApp} disabled={audience === "members"} onChange={(e) => setInApp(e.target.checked)} />
          </div>
          <Field
            label={t("announce.message")}
            required
            hint={sms ? t(count.n === 1 ? "announce.oneText" : "announce.manyTexts", { 0: count.n, 1: count.left }) + (count.gsm ? "" : ` ${t("announce.specialChars")}`) : undefined}
          >
            <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={459} rows={4} required />
          </Field>
          {reach && (
            <DetailList
              cols={3}
              items={[
                { label: t("announce.phones"), value: fmtNum(reach.phones) },
                { label: t("announce.accounts"), value: fmtNum(reach.accounts) },
                { label: t("announce.notReached"), value: t("announce.notReachedValue", { 0: fmtNum(reach.noPhone), 1: fmtNum(reach.optedOut) }) },
              ]}
            />
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirming}
        tone="primary"
        title={t("announce.confirmTitle")}
        message={[
          sms && reach ? t("announce.confirmSms", { 0: fmtNum(reach.phones), 1: fmtNum(reach.phones * count.n) }) : "",
          inApp && reach ? t("announce.confirmApp", { 0: fmtNum(reach.accounts) }) : "",
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel={sending ? t("announce.sending") : t("announce.send")}
        onConfirm={send}
        onCancel={() => setConfirming(false)}
      />

      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? toName(open) : ""} description={open ? `${open.code} · ${fmtDate(open.createdAt)} · ${open.sentByName ?? ""}` : undefined} footer={<Button variant="secondary" onClick={() => setOpen(null)}>{t("common.close")}</Button>}>
        {open && (
          <div className="flex flex-col gap-4">
            <p className="whitespace-pre-wrap rounded-control border border-line bg-paper p-3">{open.text}</p>
            <DetailList
              cols={3}
              items={[
                { label: t("announce.who"), value: t(`announce.aud${open.audience[0].toUpperCase()}${open.audience.slice(1)}`) },
                { label: t("announce.bySms"), value: open.sms ? t("announce.textsDelivered", { 0: fmtNum(open.delivered), 1: fmtNum(open.recipients) }) : "—" },
                { label: t("announce.byApp"), value: open.inApp ? fmtNum(open.notified) : "—" },
              ]}
            />
            {!!open.failures?.length && (
              <div>
                <h3 className="mb-2 font-medium">{t("announce.failures")}</h3>
                <ul className="divide-y divide-line border-y border-line">
                  {open.failures.map((f) => (
                    <li key={f.id} className="flex justify-between gap-3 py-2">
                      <span>{f.name ?? "—"} <span className="text-ink-2 tabular-nums">{f.phone}</span></span>
                      <span className="text-sm text-ink-2">{f.error}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
