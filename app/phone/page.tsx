"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, CloudOff, Coins, Home, Plus, RefreshCw, Search, Trash2, UserPlus, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RegisterFields } from "@/components/RegisterFields";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  Checkbox,
  DetailList,
  Field,
  FieldGroup,
  FieldRow,
  IconButton,
  Input,
  Notice,
  Panel,
  RecordPicker,
  SearchSelect,
  Select,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Tr,
  cn,
} from "@/components/ui";
import { authService } from "@/lib/auth";
import { apiError } from "@/lib/forms";
import { enumOptions, fmtDate, fmtMoney, t, tEnum } from "@/lib/i18n";
import { newRef, submit, useOutbox, type OutboxItem } from "@/lib/offline";
import { useRules } from "@/lib/rules";
import { endTask, startTask, type Task } from "@/lib/usage";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useCommunities, usePlaces } from "@/lib/usePlaces";

type Job = "member" | "household" | "gift" | "sacrament" | "find";

const TIMER: Record<Exclude<Job, "find">, Task> = {
  member: "member_registration",
  household: "household_registration",
  gift: "gift",
  sacrament: "sacrament",
};

/** Today's date where the phone is (not in UTC). */
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

type MemberRow = { id: string; firstName: string; lastName: string; membershipNumber?: string; phone?: string; community?: { name: string }; parish?: { name: string }; dateOfBirth?: string; category?: string; household?: { name: string; code: string } };

/**
 * Quick entry for parish secretaries and community leaders on a phone. Works without a
 * connection: what is saved offline waits on the phone with a temporary number and is sent
 * as soon as the phone is back online.
 */
export default function PhonePage() {
  const user = useCurrentUser();
  const box = useOutbox();
  const [job, setJob] = useState<Job | null>(null);
  const [done, setDone] = useState<{ number: string; label: string; queued: boolean } | null>(null);
  const places = usePlaces(!!user);
  const [parishId, setParishId] = useState("");

  useEffect(() => {
    if (!parishId && places.parishes.length) setParishId(user?.parishId || places.parishes[0].id);
  }, [places.parishes, parishId, user?.parishId]);

  const open = (j: Job) => {
    setDone(null);
    setJob(j);
    if (j !== "find") startTask(TIMER[j]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const finished = (j: Exclude<Job, "find">, r: { number: string; label: string; queued: boolean }) => {
    if (!r.queued) endTask(TIMER[j]);
    setDone(r);
  };

  if (!user) return null;
  const can = (res: string) => authService.can(res, "CREATE");
  const tasks: { job: Job; icon: React.ReactNode; title: string; note: string; show: boolean }[] = [
    { job: "member", icon: <UserPlus />, title: t("phone.registerMember"), note: t("phone.registerMemberNote"), show: can("MEMBERS") },
    { job: "household", icon: <Home />, title: t("phone.registerHousehold"), note: t("phone.registerHouseholdNote"), show: can("MEMBERS") },
    { job: "gift", icon: <Coins />, title: t("phone.recordGift"), note: t("phone.recordGiftNote"), show: can("CONTRIBUTIONS") },
    { job: "sacrament", icon: <Award />, title: t("phone.recordService"), note: t("phone.recordServiceNote"), show: can("SACRAMENTS") },
    { job: "find", icon: <Search />, title: t("phone.findMember"), note: t("phone.findMemberNote"), show: authService.can("MEMBERS", "VIEW") },
  ];

  return (
    <AppShell title={t("phone.title")} subtitle={box.online ? t("phone.subtitle") : t("phone.subtitleOffline")}>
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        {!box.online && (
          <Notice tone="warn">
            <span className="flex items-start gap-2">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {t("phone.offlineNotice")}
            </span>
          </Notice>
        )}

        {places.manyParishes && (
          <Field label={t("phone.workingFor")}>
            <SearchSelect value={parishId} onChange={setParishId} options={places.parishOptions()} />
          </Field>
        )}

        {done ? (
          <Panel>
            <div className="flex flex-col items-start gap-3">
              <CheckCircle2 className="h-8 w-8 text-brand" aria-hidden />
              <div>
                <p className="text-lg font-semibold text-ink">{done.queued ? t("phone.keptOnPhone") : t("phone.saved")}</p>
                <p className="text-ink-2">{done.label}</p>
              </div>
              {done.number && (
                <p className="text-base text-ink">
                  {done.queued ? t("phone.tempNumber") : t("phone.number")}{" "}
                  <span className="font-serif text-xl font-semibold">{done.number}</span>
                </p>
              )}
              {done.queued && <p className="text-sm text-ink-2">{t("phone.tempNumberNote")}</p>}
              <div className="flex flex-wrap gap-2">
                <Button icon={<Plus className="h-4 w-4" />} onClick={() => job && open(job)}>{t("phone.another")}</Button>
                <Button variant="secondary" onClick={() => { setDone(null); setJob(null); }}>{t("phone.backToTasks")}</Button>
              </div>
            </div>
          </Panel>
        ) : job ? (
          <Panel
            title={tasks.find((x) => x.job === job)?.title}
            actions={<IconButton label={t("common.close")} onClick={() => setJob(null)}><X className="h-4 w-4" /></IconButton>}
          >
            {job === "member" && <MemberForm parishId={parishId} onDone={(r) => finished("member", r)} />}
            {job === "household" && <HouseholdForm parishId={parishId} onDone={(r) => finished("household", r)} />}
            {job === "gift" && <GiftForm parishId={parishId} outbox={box.items} onDone={(r) => finished("gift", r)} />}
            {job === "sacrament" && <ServiceForm parishId={parishId} outbox={box.items} onDone={(r) => finished("sacrament", r)} />}
            {job === "find" && <FindMember />}
          </Panel>
        ) : (
          <ul className="flex flex-col gap-2">
            {tasks.filter((x) => x.show).map((x) => (
              <li key={x.job}>
                <button
                  type="button"
                  onClick={() => open(x.job)}
                  className="flex w-full items-center gap-4 rounded-panel border border-line bg-surface px-4 py-4 text-left transition-colors hover:border-brand/40 hover:bg-brand-tint/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand [&>svg]:h-5 [&>svg]:w-5">{x.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-md font-semibold text-ink">{x.title}</span>
                    <span className="block text-sm text-ink-2">{x.note}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <Outbox />
      </div>
    </AppShell>
  );
}

// ── Forms

type Done = (r: { number: string; label: string; queued: boolean }) => void;

function useSave(onDone: Done) {
  const { addToast } = useToast();
  const [saving, setSaving] = useState(false);
  const run = async (kind: OutboxItem["kind"], url: string, body: Record<string, any>, label: string) => {
    setSaving(true);
    try {
      const r = await submit(kind, url, body, label);
      onDone({ number: r.number ?? "", label, queued: "queued" in r });
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };
  return { saving, run };
}

function MemberForm({ parishId, onDone }: { parishId: string; onDone: Done }) {
  const rules = useRules();
  const communities = useCommunities(parishId || undefined);
  const { saving, run } = useSave(onDone);
  const [f, setF] = useState({ firstName: "", lastName: "", gender: "", dateOfBirth: "", phone: "", communityId: "", category: "", membershipDate: today(), consentGiven: false });
  const [extra, setExtra] = useState<Record<string, any>>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, any> = { ...f, parishId, extra };
    for (const k of ["phone", "communityId", "category"]) if (!body[k]) delete body[k];
    if (f.consentGiven) body.consentDate = today();
    run("member", "/members", body, `${f.firstName} ${f.lastName}`);
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <FieldRow>
        <Field label={t("entry.firstName")} required><Input value={f.firstName} onChange={set("firstName")} required autoComplete="off" /></Field>
        <Field label={t("entry.lastName")} required><Input value={f.lastName} onChange={set("lastName")} required autoComplete="off" /></Field>
      </FieldRow>
      <FieldRow>
        <Field label={t("entry.gender")} required>
          <Select value={f.gender} onChange={set("gender")} required>
            <option value="">{t("rules.choose")}</option>
            {enumOptions("gender").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <Field label={t("entry.dateOfBirth")} required><Input type="date" value={f.dateOfBirth} onChange={set("dateOfBirth")} max={today()} required /></Field>
      </FieldRow>
      <FieldRow>
        <Field label={t("field.phone")}><Input type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} placeholder="07…" /></Field>
        <Field label={t("phone.category")}>
          <Select value={f.category} onChange={set("category")}>
            <option value="">{t("rules.choose")}</option>
            {rules.categories.map((c) => <option key={c.code} value={c.code}>{rules.category(c.code)}</option>)}
          </Select>
        </Field>
      </FieldRow>
      <FieldRow>
        {communities.length > 0 && (
          <Field label={t("common.community")}>
            <SearchSelect value={f.communityId} onChange={(communityId) => setF((x) => ({ ...x, communityId }))} options={communities} emptyLabel={t("phone.noCommunity")} />
          </Field>
        )}
        <Field label={t("phone.memberSince")} required><Input type="date" value={f.membershipDate} onChange={set("membershipDate")} required /></Field>
      </FieldRow>
      <RegisterFields fields={rules.fields} value={extra} onChange={setExtra} />
      <Checkbox
        label={t("phone.consent")}
        description={t("phone.consentNote")}
        checked={f.consentGiven}
        onChange={(e) => setF((x) => ({ ...x, consentGiven: e.target.checked }))}
      />
      <Button type="submit" loading={saving} className="h-12 text-md">{t("phone.saveMember")}</Button>
    </form>
  );
}

type Person = { firstName: string; lastName: string; gender: string; dateOfBirth: string; householdRole: string };
const PERSON: Person = { firstName: "", lastName: "", gender: "", dateOfBirth: "", householdRole: "" };

function HouseholdForm({ parishId, onDone }: { parishId: string; onDone: Done }) {
  const communities = useCommunities(parishId || undefined);
  const { saving, run } = useSave(onDone);
  const [f, setF] = useState({ name: "", communityId: "", phone: "", village: "", cell: "" });
  const [people, setPeople] = useState<Person[]>([{ ...PERSON, householdRole: "head" }]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setP = (i: number, k: keyof Person, v: string) => setPeople((ps) => ps.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const membershipDate = today();
    const body: Record<string, any> = {
      ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
      parishId,
      clientRef: newRef(),
      members: people.map((p) => ({ ...p, phone: p.householdRole === "head" && f.phone ? f.phone : undefined, membershipDate })),
    };
    run("household", "/households", body, t("phone.householdLabel", { name: f.name, n: people.length }));
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      <FieldGroup title={t("phone.theHousehold")}>
        <Field label={t("phone.householdName")} hint={t("phone.householdNameHint")} required><Input value={f.name} onChange={set("name")} required /></Field>
        <FieldRow>
          {communities.length > 0 && (
            <Field label={t("common.community")}>
              <SearchSelect value={f.communityId} onChange={(communityId) => setF((x) => ({ ...x, communityId }))} options={communities} emptyLabel={t("phone.noCommunity")} />
            </Field>
          )}
          <Field label={t("field.phone")}><Input type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} /></Field>
        </FieldRow>
        <FieldRow>
          <Field label={t("field.cell")}><Input value={f.cell} onChange={set("cell")} /></Field>
          <Field label={t("field.village")}><Input value={f.village} onChange={set("village")} /></Field>
        </FieldRow>
      </FieldGroup>

      <FieldGroup title={t("phone.peopleInHousehold")} description={t("phone.peopleNote")}>
        {people.map((p, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-control border border-line-soft p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-ink-2">{t("phone.person", { n: i + 1 })}</p>
              {people.length > 1 && (
                <IconButton label={t("phone.removePerson")} size="sm" onClick={() => setPeople((ps) => ps.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              )}
            </div>
            <FieldRow>
              <Field label={t("entry.firstName")} required><Input value={p.firstName} onChange={(e) => setP(i, "firstName", e.target.value)} required /></Field>
              <Field label={t("entry.lastName")} required><Input value={p.lastName} onChange={(e) => setP(i, "lastName", e.target.value)} required /></Field>
            </FieldRow>
            <FieldRow cols={3}>
              <Field label={t("entry.gender")} required>
                <Select value={p.gender} onChange={(e) => setP(i, "gender", e.target.value)} required>
                  <option value="">{t("rules.choose")}</option>
                  {enumOptions("gender").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              </Field>
              <Field label={t("entry.dateOfBirth")} required><Input type="date" value={p.dateOfBirth} max={today()} onChange={(e) => setP(i, "dateOfBirth", e.target.value)} required /></Field>
              <Field label={t("phone.role")}>
                <Select value={p.householdRole} onChange={(e) => setP(i, "householdRole", e.target.value)}>
                  <option value="">{t("rules.choose")}</option>
                  {enumOptions("householdRole").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              </Field>
            </FieldRow>
          </div>
        ))}
        {people.length < 30 && (
          <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setPeople((ps) => [...ps, { ...PERSON, lastName: ps[0]?.lastName ?? "", householdRole: "child" }])}>
            {t("phone.addPerson")}
          </Button>
        )}
      </FieldGroup>
      <Button type="submit" loading={saving} className="h-12 text-md">{t("phone.saveHousehold")}</Button>
    </form>
  );
}

/** Who a gift or a service is for: a member from the register, one registered on this phone and not yet sent, or a name. */
function WhoField({
  outbox,
  parishId,
  value,
  onChange,
}: {
  outbox: OutboxItem[];
  parishId: string;
  value: { memberId: string; memberRef: string; name: string };
  onChange: (v: { memberId: string; memberRef: string; name: string }) => void;
}) {
  const box = useOutbox();
  const waitingMembers = outbox.filter((i) => i.kind === "member");
  return (
    <>
      {box.online && (
        <Field label={t("phone.member")} hint={t("phone.memberHint")}>
          <RecordPicker<MemberRow>
            path="/members"
            value={value.memberId}
            filters={{ parishId }}
            onChange={(id, row) => onChange({ memberId: id, memberRef: "", name: row ? `${row.firstName} ${row.lastName}` : "" })}
            label={(m) => `${m.firstName} ${m.lastName}`}
            detail={(m) => m.membershipNumber}
          />
        </Field>
      )}
      {waitingMembers.length > 0 && !value.memberId && (
        <Field label={t("phone.registeredHere")}>
          <Select value={value.memberRef} onChange={(e) => onChange({ memberId: "", memberRef: e.target.value, name: waitingMembers.find((m) => m.id === e.target.value)?.label ?? "" })}>
            <option value="">{t("rules.choose")}</option>
            {waitingMembers.map((m) => <option key={m.id} value={m.id}>{m.label} ({m.tempNumber})</option>)}
          </Select>
        </Field>
      )}
      {!value.memberId && !value.memberRef && (
        <Field label={box.online ? t("phone.orName") : t("phone.name")} required>
          <Input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} required />
        </Field>
      )}
    </>
  );
}

function GiftForm({ parishId, outbox, onDone }: { parishId: string; outbox: OutboxItem[]; onDone: Done }) {
  const rules = useRules();
  const { saving, run } = useSave(onDone);
  const [who, setWho] = useState({ memberId: "", memberRef: "", name: "" });
  const [anonymous, setAnonymous] = useState(false);
  const [f, setF] = useState({ type: "", amount: "", paymentMethod: "cash", date: today(), contributorPhone: "", transactionReference: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, any> = { ...f, amount: Number(f.amount), parishId };
    for (const k of ["contributorPhone", "transactionReference"]) if (!body[k]) delete body[k];
    if (anonymous) body.isAnonymous = true;
    else if (who.memberId) body.memberId = who.memberId;
    else if (who.memberRef) body.memberRef = who.memberRef;
    else body.contributorName = who.name;
    const giver = anonymous ? t("phone.anonymous") : who.name;
    run("gift", "/contributions", body, `${rules.giftType(f.type)}, ${fmtMoney(Number(f.amount))}${giver ? `, ${giver}` : ""}`);
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <FieldRow>
        <Field label={t("phone.giftKind")} required>
          <Select value={f.type} onChange={set("type")} required>
            <option value="">{t("rules.choose")}</option>
            {rules.giftTypes.map((c) => <option key={c.code} value={c.code}>{rules.giftType(c.code)}</option>)}
          </Select>
        </Field>
        <Field label={t("phone.amount")} required>
          <Input type="number" inputMode="numeric" min={1} step="any" value={f.amount} onChange={set("amount")} required />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label={t("phone.paidBy")} required>
          <Select value={f.paymentMethod} onChange={set("paymentMethod")} required>
            {enumOptions("paymentMethod").filter((o) => o.value !== "cheque").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <Field label={t("phone.date")} required><Input type="date" value={f.date} max={today()} onChange={set("date")} required /></Field>
      </FieldRow>
      {f.paymentMethod !== "cash" && (
        <Field label={t("phone.reference")}><Input value={f.transactionReference} onChange={set("transactionReference")} /></Field>
      )}
      <Checkbox label={t("phone.anonymousGift")} checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
      {!anonymous && (
        <>
          <WhoField outbox={outbox} parishId={parishId} value={who} onChange={setWho} />
          {!who.memberId && !who.memberRef && (
            <Field label={t("field.phone")}><Input type="tel" inputMode="tel" value={f.contributorPhone} onChange={set("contributorPhone")} /></Field>
          )}
        </>
      )}
      <Button type="submit" loading={saving} className="h-12 text-md">{t("phone.saveGift")}</Button>
    </form>
  );
}

function ServiceForm({ parishId, outbox, onDone }: { parishId: string; outbox: OutboxItem[]; onDone: Done }) {
  const { saving, run } = useSave(onDone);
  const [who, setWho] = useState({ memberId: "", memberRef: "", name: "" });
  const [f, setF] = useState({ type: "baptism", date: today(), memberDateOfBirth: "", clergyName: "", location: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, any> = { ...f, parishId };
    for (const k of ["memberDateOfBirth", "clergyName", "location"]) if (!body[k]) delete body[k];
    if (who.memberId) body.memberId = who.memberId;
    else if (who.memberRef) body.memberRef = who.memberRef;
    else body.memberName = who.name;
    if (who.memberId || who.memberRef) delete body.memberDateOfBirth;
    run("sacrament", "/sacraments", body, `${tEnum("sacramentType", f.type)}, ${who.name}, ${fmtDate(f.date)}`);
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <FieldRow>
        <Field label={t("phone.service")} required>
          <Select value={f.type} onChange={set("type")} required>
            {enumOptions("sacramentType").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <Field label={t("phone.date")} required><Input type="date" value={f.date} max={today()} onChange={set("date")} required /></Field>
      </FieldRow>
      <WhoField outbox={outbox} parishId={parishId} value={who} onChange={setWho} />
      {!who.memberId && !who.memberRef && (
        <Field label={t("entry.dateOfBirth")}><Input type="date" value={f.memberDateOfBirth} max={today()} onChange={set("memberDateOfBirth")} /></Field>
      )}
      <FieldRow>
        <Field label={t("phone.minister")}><Input value={f.clergyName} onChange={set("clergyName")} /></Field>
        <Field label={t("phone.place")}><Input value={f.location} onChange={set("location")} /></Field>
      </FieldRow>
      <Button type="submit" loading={saving} className="h-12 text-md">{t("phone.saveService")}</Button>
    </form>
  );
}

function FindMember() {
  const box = useOutbox();
  const [m, setM] = useState<MemberRow | null>(null);
  const rules = useRules();
  if (!box.online) return <Notice tone="info">{t("phone.findOffline")}</Notice>;
  return (
    <div className="flex flex-col gap-4">
      <Field label={t("phone.searchMember")}>
        <RecordPicker<MemberRow>
          path="/members"
          value={m?.id ?? ""}
          onChange={(_, row) => setM(row)}
          label={(r) => `${r.firstName} ${r.lastName}`}
          detail={(r) => [r.membershipNumber, r.phone].filter(Boolean).join(", ")}
        />
      </Field>
      {m && (
        <>
          <DetailList
            items={[
              { label: t("phone.number"), value: m.membershipNumber },
              { label: t("field.phone"), value: m.phone || "—" },
              { label: t("common.parish"), value: m.parish?.name },
              { label: t("common.community"), value: m.community?.name || "—" },
              { label: t("phone.category"), value: rules.category(m.category) || "—" },
              { label: t("households.household"), value: m.household ? `${m.household.name} (${m.household.code})` : "—" },
            ]}
          />
          <Link href={`/members?edit=${m.id}`} className="text-brand underline">{t("phone.openRecord")}</Link>
        </>
      )}
    </div>
  );
}

// ── Records waiting on this phone

function Outbox() {
  const box = useOutbox();
  const [confirm, setConfirm] = useState<string | null>(null);
  const sentToday = useMemo(() => box.sent.filter((s) => Date.now() - s.at < 7 * 86400000), [box.sent]);
  if (!box.items.length && !sentToday.length) return null;

  return (
    <div id="outbox" className="flex flex-col gap-5">
      {box.items.length > 0 && (
        <Panel
          flush
          title={t("phone.waitingTitle", { n: box.items.length })}
          description={box.online ? t("phone.waitingOnline") : t("phone.waitingOffline")}
          actions={
            box.online && (
              <Button size="sm" variant="secondary" loading={box.busy} icon={<RefreshCw className="h-4 w-4" />} onClick={() => box.sync()}>
                {t("phone.sendNow")}
              </Button>
            )
          }
        >
          <Table label={t("phone.waitingTitle", { n: box.items.length })}>
            <THead>
              <Th>{t("phone.record")}</Th>
              <Th>{t("phone.tempNumber")}</Th>
              <Th><span className="sr-only">{t("common.actions")}</span></Th>
            </THead>
            <TBody>
              {box.items.map((i) => (
                <Tr key={i.id}>
                  <Td>
                    <div className="font-medium">{i.label}</div>
                    <div className="text-sm text-ink-3">{t(`phone.kind.${i.kind}`)}, {fmtDate(new Date(i.createdAt), true)}</div>
                    {i.status === "failed" && <div className="mt-1 text-sm text-bad">{i.error}</div>}
                  </Td>
                  <Td>
                    <Badge tone={i.status === "failed" ? "bad" : "warn"}>{i.tempNumber}</Badge>
                  </Td>
                  <Td align="right">
                    <span className="inline-flex gap-1">
                      {i.status === "failed" && box.online && (
                        <Button size="sm" variant="ghost" onClick={() => box.retry(i.id)}>{t("phone.tryAgain")}</Button>
                      )}
                      {confirm === i.id ? (
                        <Button size="sm" variant="danger" onClick={() => { box.remove(i.id); setConfirm(null); }}>{t("phone.confirmDiscard")}</Button>
                      ) : (
                        <IconButton label={t("phone.discard")} size="sm" onClick={() => setConfirm(i.id)}><Trash2 className="h-4 w-4" /></IconButton>
                      )}
                    </span>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Panel>
      )}

      {sentToday.length > 0 && (
        <Panel flush title={t("phone.sentTitle")} description={t("phone.sentNote")}>
          <Table label={t("phone.sentTitle")}>
            <THead>
              <Th>{t("phone.record")}</Th>
              <Th>{t("phone.tempNumber")}</Th>
              <Th>{t("phone.number")}</Th>
            </THead>
            <TBody>
              {sentToday.map((s) => (
                <Tr key={s.tempNumber}>
                  <Td>
                    <div>{s.label}</div>
                    <div className="text-sm text-ink-3">{fmtDate(new Date(s.at), true)}</div>
                  </Td>
                  <Td className="text-ink-3 line-through">{s.tempNumber}</Td>
                  <Td className={cn("font-medium", !s.number && "text-ink-3")}>{s.number || "—"}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Panel>
      )}
    </div>
  );
}
