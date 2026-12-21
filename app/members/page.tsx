"use client";

import { useEffect, useState } from "react";
import { FileDown, KeyRound, Link2, Plus, Users } from "lucide-react";
import { AppShell, attachmentUrl } from "@/components/AppShell";
import { DataTransfer, RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { RegisterFields } from "@/components/RegisterFields";
import { MemberFormLink } from "@/components/MemberFormLink";
import { useToast } from "@/components/ToastProvider";
import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  IconButton,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  Input,
  Modal,
  Pagination,
  RecordPicker,
  Panel,
  SearchInput,
  Select,
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Th,
  Toolbar,
  Tr,
  statusTone, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { ageOn, apiError, clean } from "@/lib/forms";
import { downloadFile } from "@/lib/files";
import { enumOptions, t, tEnum } from "@/lib/i18n";
import { useRules } from "@/lib/rules";
import { endTask, startTask } from "@/lib/usage";
import { useEditParam } from "@/lib/useEditParam";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface Member {
  id: string;
  firstName: string;
  lastName: string;
  membershipNumber: string;
  gender: string;
  dateOfBirth: string;
  phone?: string;
  email?: string;
  address?: string;
  occupation?: string;
  membershipDate?: string;
  consentGiven?: boolean;
  guardianName?: string;
  parishId: string;
  communityId?: string;
  status: string;
  baptismDate?: string;
  confirmationDate?: string;
  marriageDate?: string;
  photoUrl?: string;
  parish?: { name: string };
  community?: { name: string };
  category?: string;
  extra?: Record<string, any>;
  householdId?: string;
  householdRole?: string;
  household?: { id: string; name: string; code: string };
}

const STATUSES = ["active", "inactive", "transferred", "deceased"];
const today = () => new Date().toISOString().slice(0, 10);
const day = (d?: string) => (d ?? "").slice(0, 10);

const empty = () => ({
  firstName: "",
  lastName: "",
  gender: "male",
  dateOfBirth: "",
  membershipDate: today(),
  phone: "",
  email: "",
  address: "",
  occupation: "",
  parishId: "",
  communityId: "",
  status: "active",
  isBaptized: false,
  baptismDate: "",
  isConfirmed: false,
  confirmationDate: "",
  isMarried: false,
  marriageDate: "",
  consentGiven: false,
  guardianName: "",
  category: "",
  householdId: "",
  householdRole: "",
  extra: {} as Record<string, any>,
});

export default function MembersPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "", communityId: "" });
  const [status, setStatus] = useState("");
  const filters = { ...place, status };
  const list = usePagedList<Member>("/members", { enabled: !!user, filters });
  const places = usePlaces(!!user);
  const [formPresbytery, setFormPresbytery] = useState("");

  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Member | null>(null);
  const [toInvite, setToInvite] = useState<Member | null>(null);
  const [statementOf, setStatementOf] = useState<Member | null>(null);
  const [statementYear, setStatementYear] = useState(String(new Date().getFullYear()));
  const [gettingStatement, setGettingStatement] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [linkFor, setLinkFor] = useState<Member | null>(null);
  const [householdLabel, setHouseholdLabel] = useState("");
  const [origCategory, setOrigCategory] = useState("");
  const rules = useRules();

  const can = (action: string) => authService.can("MEMBERS", action);
  const set = (k: keyof ReturnType<typeof empty>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const openNew = () => {
    setEditingId(null);
    const only = places.parishes.length === 1 ? places.parishes[0].id : "";
    setForm({ ...empty(), parishId: place.parishId || only, communityId: place.communityId });
    setFormPresbytery(place.presbyteryId || places.presbyteryOf(place.parishId || only));
    setHouseholdLabel("");
    setFormOpen(true);
    startTask("member_registration");
  };

  const openEdit = (m: Member) => {
    setEditingId(m.id);
    setForm({
      firstName: m.firstName,
      lastName: m.lastName,
      gender: m.gender,
      dateOfBirth: day(m.dateOfBirth),
      membershipDate: day(m.membershipDate),
      phone: m.phone ?? "",
      email: m.email ?? "",
      address: m.address ?? "",
      occupation: m.occupation ?? "",
      parishId: m.parishId,
      communityId: m.communityId ?? "",
      status: m.status,
      isBaptized: !!m.baptismDate,
      baptismDate: day(m.baptismDate),
      isConfirmed: !!m.confirmationDate,
      confirmationDate: day(m.confirmationDate),
      isMarried: !!m.marriageDate,
      marriageDate: day(m.marriageDate),
      consentGiven: !!m.consentGiven,
      guardianName: m.guardianName ?? "",
      category: m.category ?? "",
      householdId: m.householdId ?? "",
      householdRole: m.householdRole ?? "",
      extra: m.extra ?? {},
    });
    setHouseholdLabel(m.household ? `${m.household.name} (${m.household.code})` : "");
    setOrigCategory(m.category ?? "");
    setFormPresbytery(places.presbyteryOf(m.parishId));
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Sacrament dates are sent only when the matching box is ticked.
      const payload = clean(
        {
          ...form,
          baptismDate: form.isBaptized ? form.baptismDate : "",
          confirmationDate: form.isConfirmed ? form.confirmationDate : "",
          marriageDate: form.isMarried ? form.marriageDate : "",
          consentDate: form.consentGiven ? today() : "",
        },
        ["isBaptized", "isConfirmed", "isMarried", "extra", "householdId", "householdRole", "category"],
      ) as Record<string, any>;
      payload.extra = form.extra;
      // Empty means "none": sent as null when editing so a household or category can be cleared.
      for (const k of ["householdId", "householdRole", "category"] as const) {
        if (form[k]) payload[k] = form[k];
        else if (editingId) payload[k] = null;
      }
      // A category the Synod has since hidden stays on the record unless someone changes it.
      if (editingId && form.category === origCategory) delete payload.category;
      if (editingId) await api.patch(`/members/${editingId}`, payload);
      else {
        await api.post("/members", payload);
        endTask("member_registration");
      }
      addToast(editingId ? t("members.memberSDetailsSaved") : t("members.memberRegistered"), "success");
      setFormOpen(false);
      list.reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  /** Create a member sign-in for the self-service page; the invitation goes to the member's email. */
  const invite = async () => {
    if (!toInvite) return;
    setInviting(true);
    try {
      await api.post(`/members/${toInvite.id}/account`, {});
      addToast(t("myRecord.invitationSent", { 0: toInvite.email ?? "" }), "success");
      setToInvite(null);
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setInviting(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/members/${toDelete.id}`);
      addToast(t("members.memberRemovedFromTheRegister"), "success");
      setToDelete(null);
      list.reload();
    } catch (err) {
      addToast(apiError(err, t("members.theMemberCouldNotBeRemoved")), "error");
    } finally {
      setDeleting(false);
    }
  };

  useEditParam<Member>("/members", !!user && can("UPDATE"), openEdit);

  if (!user) return null;

  const filtered = !!(list.query || place.presbyteryId || place.parishId || place.communityId || status);
  const minor = !!form.dateOfBirth && ageOn(form.dateOfBirth) < 16;

  return (
    <AppShell
      title={t("members.members")}
      subtitle={t("members.theRegisterOfChurchMembers")}
      actions={
        <>
          <DataTransfer
            module="members"
            onImported={list.reload}
            canImport={can("UPLOAD")}
            canExport={can("DOWNLOAD")}
            pdf
            filters={filters}
          />
          {can("CREATE") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {t("members.registerAMember")}
            </Button>
          )}
        </>
      }
    >
      <Panel flush>
        <Toolbar>
          <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchMembers")} className="md:w-80" />
          <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ ...v, communityId: v.communityId ?? "" })} community />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("common.status")} className="md:w-44">
            <option value="">{t("members.allStatuses")}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{tEnum("memberStatus", s)}</option>
            ))}
          </Select>
        </Toolbar>
        <Table phoneHide={[2, 3, 4]} label={t("members.members")}>
          <THead>
            <Th>{t("members.member")}</Th>
            <Th>{t("members.parishCommunity")}</Th>
            <Th>{t("common.sacraments")}</Th>
            <Th>{t("members.contact")}</Th>
            <Th>{t("common.status")}</Th>
            <Th><span className="sr-only">{t("common.actions")}</span></Th>
          </THead>
          <TBody>
            {list.loading && !list.items.length ? (
              <TableState colSpan={6} loading />
            ) : !list.items.length ? (
              <TableState
                colSpan={6}
                empty={
                  filtered ? (
                    t("common.noResults")
                  ) : (
                    <EmptyState
                      icon={<Users />}
                      title={t("list.noMembers")}
                      action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("members.registerAMember")}</Button>}
                    />
                  )
                }
              />
            ) : (
              list.items.map((m) => {
                const name = `${m.firstName} ${m.lastName}`;
                const sacraments = [
                  m.baptismDate && t("members.baptized"),
                  m.confirmationDate && t("members.confirmed"),
                  m.marriageDate && t("members.marriedInChurch"),
                ].filter(Boolean) as string[];
                return (
                  <Tr key={m.id}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={name} src={m.photoUrl ? attachmentUrl(m.photoUrl) : null} size="sm" />
                        <div>
                          <div className="font-medium">{name}</div>
                          <div className="text-sm text-ink-3">{m.membershipNumber}{m.category ? `, ${rules.category(m.category)}` : ""}</div>
                          <PhoneOnly>{m.parish?.name ?? "—"}{m.community?.name ? `, ${m.community.name}` : ""}</PhoneOnly>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div>{m.parish?.name ?? "—"}</div>
                      <div className="text-sm text-ink-2">{m.community?.name ?? t("members.noCommunity")}</div>
                      {m.household && <div className="text-sm text-ink-3">{m.household.name}</div>}
                    </Td>
                    <Td>
                      {sacraments.length ? (
                        <div className="flex flex-wrap gap-1">
                          {sacraments.map((s) => (
                            <Badge key={s}>{s}</Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-ink-3">—</span>
                      )}
                    </Td>
                    <Td>
                      <div>{m.phone || <span className="text-ink-3">—</span>}</div>
                      {m.email && <div className="text-sm text-ink-2">{m.email}</div>}
                    </Td>
                    <Td>
                      <Badge tone={statusTone(m.status)}>{tEnum("memberStatus", m.status)}</Badge>
                    </Td>
                    <Td>
                      <RowActions
                        onEdit={can("UPDATE") ? () => openEdit(m) : undefined}
                        onDelete={can("DELETE") ? () => setToDelete(m) : undefined}
                        deleteLabel={t("members.remove")}
                      >
                        {authService.can("CONTRIBUTIONS", "DOWNLOAD") && (
                          <IconButton label={t("downloads.statement")} size="sm" onClick={() => setStatementOf(m)}>
                            <FileDown className="h-4 w-4" />
                          </IconButton>
                        )}
                        {can("UPDATE") && (
                          <IconButton label={t("selfForm.sendLink")} size="sm" onClick={() => setLinkFor(m)}>
                            <Link2 className="h-4 w-4" />
                          </IconButton>
                        )}
                        {authService.can("USERS", "CREATE") && m.email && (
                          <IconButton label={t("myRecord.giveSignIn")} size="sm" onClick={() => setToInvite(m)}>
                            <KeyRound className="h-4 w-4" />
                          </IconButton>
                        )}
                      </RowActions>
                    </Td>
                  </Tr>
                );
              })
            )}
          </TBody>
        </Table>
        <Pagination {...list.pager} />
      </Panel>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? t("members.editMember") : t("members.registerAMember")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{editingId ? t("common.saveChanges") : t("members.registerAMember")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("members.personalDetails")}>
            <FieldRow>
              <Field label={t("common.firstName")} required>
                <Input value={form.firstName} onChange={set("firstName")} required autoComplete="off" />
              </Field>
              <Field label={t("common.lastName")} required>
                <Input value={form.lastName} onChange={set("lastName")} required autoComplete="off" />
              </Field>
            </FieldRow>
            <FieldRow cols={3}>
              <Field label={t("members.sex")} required>
                <Select value={form.gender} onChange={set("gender")}>
                  <option value="male">{tEnum("gender", "male")}</option>
                  <option value="female">{tEnum("gender", "female")}</option>
                </Select>
              </Field>
              <Field label={t("common.dateOfBirth")} required>
                <Input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} max={today()} required />
              </Field>
              <Field label={t("members.occupation")}>
                <Input value={form.occupation} onChange={set("occupation")} placeholder={t("members.eGTeacherFarmerTrader")} />
              </Field>
            </FieldRow>
            <Field label={t("phone.category")}>
              <Select value={form.category} onChange={set("category")}>
                <option value="">{t("rules.choose")}</option>
                {rules.categories.map((c) => <option key={c.code} value={c.code}>{rules.category(c.code)}</option>)}
                {form.category && !rules.categories.some((c) => c.code === form.category) && <option value={form.category}>{rules.category(form.category)}</option>}
              </Select>
            </Field>
            <RegisterFields fields={rules.fields} value={form.extra} onChange={(extra) => setForm((f) => ({ ...f, extra }))} />
          </FieldGroup>

          <FieldGroup title={t("members.contactAndChurch")}>
            <FieldRow>
              <Field label={t("field.phone")}>
                <Input type="tel" value={form.phone} onChange={set("phone")} placeholder="+250 7…" />
              </Field>
              <Field label={t("common.email")}>
                <Input type="email" value={form.email} onChange={set("email")} />
              </Field>
            </FieldRow>
            <Field label={t("members.homeAddress")}>
              <Input value={form.address} onChange={set("address")} placeholder={t("members.districtSectorCellVillage")} />
            </Field>
            <PlaceFields
              places={places}
              presbyteryId={formPresbytery}
              parishId={form.parishId}
              communityId={form.communityId}
              community
              onChange={(v) => {
                setFormPresbytery(v.presbyteryId);
                setForm((f) => ({ ...f, parishId: v.parishId, communityId: v.communityId ?? "" }));
              }}
            />
            {form.parishId && (
              <FieldRow>
                <Field label={t("households.household")} hint={t("households.pickHint")}>
                  <RecordPicker<{ id: string; name: string; code: string }>
                    key={form.parishId}
                    path="/households"
                    value={form.householdId}
                    selectedLabel={householdLabel}
                    filters={{ parishId: form.parishId }}
                    onChange={(householdId, row) => {
                      setHouseholdLabel(row ? `${row.name} (${row.code})` : "");
                      setForm((f) => ({ ...f, householdId, householdRole: householdId ? f.householdRole : "" }));
                    }}
                    label={(h) => h.name}
                    detail={(h) => h.code}
                  />
                </Field>
                {form.householdId && (
                  <Field label={t("phone.role")}>
                    <Select value={form.householdRole} onChange={set("householdRole")}>
                      <option value="">{t("rules.choose")}</option>
                      {enumOptions("householdRole").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </Select>
                  </Field>
                )}
              </FieldRow>
            )}
            <FieldRow>
              <Field label={t("members.dateJoinedTheChurch")}>
                <Input type="date" value={form.membershipDate} onChange={set("membershipDate")} max={today()} />
              </Field>
              <Field label={t("members.status")} required>
                <Select value={form.status} onChange={set("status")}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{tEnum("memberStatus", s)}</option>
                  ))}
                </Select>
              </Field>
            </FieldRow>
          </FieldGroup>

          <FieldGroup title={t("common.sacramentRecords")}>
            {(
              [
                ["isBaptized", "baptismDate", "members.baptized", "members.dateOfBaptism"],
                ["isConfirmed", "confirmationDate", "members.confirmed", "members.dateOfConfirmation"],
                ["isMarried", "marriageDate", "members.marriedInChurch", "members.dateOfMarriage"],
              ] as const
            ).map(([flag, date, label, dateLabel]) => (
              <div key={flag} className="grid items-center gap-3 sm:grid-cols-2">
                <Checkbox label={t(label)} checked={form[flag]} onChange={set(flag)} />
                {form[flag] && (
                  <Field label={t(dateLabel)}>
                    <Input type="date" value={form[date]} onChange={set(date)} max={today()} />
                  </Field>
                )}
              </div>
            ))}
          </FieldGroup>

          <FieldGroup title={t("members.consentTitle")}>
            <Checkbox label={t("members.thePersonOrTheirParentOr")} checked={form.consentGiven} onChange={set("consentGiven")} />
            {minor && (
              <Field label={t("members.parentOrGuardianWhoGaveConsent")} required>
                <Input value={form.guardianName} onChange={set("guardianName")} required />
              </Field>
            )}
          </FieldGroup>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("members.removeMember")}
        message={t("members.removeThisMemberFromTheRegister")}
        confirmLabel={t("members.remove")}
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />

      <Modal
        open={!!statementOf}
        onClose={() => setStatementOf(null)}
        title={t("downloads.statement")}
        description={statementOf ? `${statementOf.firstName} ${statementOf.lastName} · ${t("downloads.statementHint")}` : undefined}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!statementOf) return;
          setGettingStatement(true);
          try {
            await downloadFile(`/contributions/statement/${statementOf.id}/pdf?year=${statementYear}`, `statement-${statementOf.membershipNumber}-${statementYear}.pdf`);
            setStatementOf(null);
          } catch (err) {
            addToast(apiError(err), "error");
          } finally {
            setGettingStatement(false);
          }
        }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setStatementOf(null)}>{t("common.discard")}</Button>
            <Button type="submit" icon={<FileDown className="h-4 w-4" />} loading={gettingStatement}>{t("downloads.downloadPdf")}</Button>
          </>
        }
      >
        <Field label={t("downloads.year")}>
          <Select value={statementYear} onChange={(e) => setStatementYear(e.target.value)}>
            {Array.from({ length: 8 }, (_, i) => String(new Date().getFullYear() - i)).map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </Select>
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!toInvite}
        title={t("myRecord.giveSignIn")}
        message={t("myRecord.giveSignInMessage", { 0: toInvite ? `${toInvite.firstName} ${toInvite.lastName}` : "", 1: toInvite?.email ?? "" })}
        confirmLabel={t("myRecord.sendInvitation")}
        tone="primary"
        loading={inviting}
        onConfirm={invite}
        onCancel={() => setToInvite(null)}
      />

      <MemberFormLink member={linkFor} onClose={() => setLinkFor(null)} />
    </AppShell>
  );
}
