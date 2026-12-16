"use client";

import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, UserCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  IconButton,
  Input,
  Loading,
  Modal,
  Pagination,
  Panel,
  SearchInput,
  Segmented,
  Select,
  TBody,
  THead,
  Table,
  TableState,
  Td,
  Textarea,
  Th,
  Toolbar,
  Tr,
  cn,
  statusTone, PhoneOnly } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { apiError, clean } from "@/lib/forms";
import { enumOptions, fmtDate, fmtNum, getLang, t, tEnum } from "@/lib/i18n";
import { monthName } from "@/lib/i18n/core";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { itemsOf, usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface ChurchEvent {
  id: string;
  title: string;
  description?: string;
  type: string;
  startDate: string;
  endDate?: string;
  location?: string;
  parishId?: string;
  presbyteryId?: string;
  communityId?: string;
  parish?: { name: string };
  expectedAttendance?: number;
  actualAttendance?: number;
  status: string;
  isRecurring: boolean;
  notes?: string;
  speakers?: string[];
}

/** ISO time → value for a datetime-local input, in the browser's own time zone. */
const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = (v: string) => (v ? new Date(v).toISOString() : "");
const time = (iso: string) => new Date(iso).toLocaleTimeString(getLang() === "en" ? "en-GB" : getLang(), { hour: "2-digit", minute: "2-digit" });

const EMPTY = {
  title: "",
  description: "",
  type: "worship_service",
  startDate: "",
  endDate: "",
  location: "",
  presbyteryId: "",
  parishId: "",
  communityId: "",
  expectedAttendance: "",
  status: "scheduled",
  isRecurring: false,
  notes: "",
  speakers: "",
};

const WEEKDAYS = ["events.sun", "events.mon", "events.tue", "events.wed", "events.thu", "events.fri", "events.sat"] as const;

export default function EventsPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const list = usePagedList<ChurchEvent>("/events", { enabled: !!user && view === "list", filters: { type, status, ...place } });
  const places = usePlaces(!!user);

  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [monthEvents, setMonthEvents] = useState<ChurchEvent[]>([]);
  const [monthLoading, setMonthLoading] = useState(false);

  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<ChurchEvent | null>(null);
  const [attending, setAttending] = useState<ChurchEvent | null>(null);
  const [attendance, setAttendance] = useState("");
  const [busy, setBusy] = useState(false);

  const loadMonth = () => {
    setMonthLoading(true);
    api
      .get(`/events/calendar/${month.getFullYear()}/${month.getMonth() + 1}`, { params: { parishId: place.parishId || undefined, presbyteryId: place.presbyteryId || undefined } })
      .then((r) => setMonthEvents(itemsOf<ChurchEvent>(r.data)))
      .catch(() => setMonthEvents([]))
      .finally(() => setMonthLoading(false));
  };

  useEffect(() => {
    if (user && view === "calendar") loadMonth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, view, month, place.parishId, place.presbyteryId]);

  const reload = () => (view === "list" ? list.reload() : loadMonth());

  const can = (action: string) => authService.can("EVENTS", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const openNew = (day?: Date) => {
    setEditingId(null);
    const start = day ? toLocalInput(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10).toISOString()) : "";
    setForm({ ...EMPTY, startDate: start, presbyteryId: place.presbyteryId, parishId: place.parishId });
    setFormOpen(true);
  };

  const openEdit = (e: ChurchEvent) => {
    setEditingId(e.id);
    setForm({
      title: e.title,
      description: e.description ?? "",
      type: e.type,
      startDate: toLocalInput(e.startDate),
      endDate: toLocalInput(e.endDate),
      location: e.location ?? "",
      presbyteryId: e.presbyteryId ?? places.presbyteryOf(e.parishId),
      parishId: e.parishId ?? "",
      communityId: e.communityId ?? "",
      expectedAttendance: e.expectedAttendance ? String(e.expectedAttendance) : "",
      status: e.status,
      isRecurring: e.isRecurring,
      notes: e.notes ?? "",
      speakers: e.speakers?.join(", ") ?? "",
    });
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = clean({
        ...form,
        // Times typed here are local: send them with the time zone so the server stores the right moment.
        startDate: toIso(form.startDate),
        endDate: toIso(form.endDate),
        expectedAttendance: form.expectedAttendance ? Number(form.expectedAttendance) : "",
        speakers: form.speakers.split(",").map((s) => s.trim()).filter(Boolean),
      });
      if (editingId) await api.patch(`/events/${editingId}`, payload);
      else await api.post("/events", payload);
      addToast(editingId ? t("events.eventUpdated") : t("events.eventAddedToTheCalendar"), "success");
      setFormOpen(false);
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await api.delete(`/events/${toDelete.id}`);
      addToast(t("events.eventDeleted"), "success");
      setToDelete(null);
      reload();
    } catch (err) {
      addToast(apiError(err, t("events.theEventCouldNotBeDeleted")), "error");
    } finally {
      setBusy(false);
    }
  };

  const saveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attending) return;
    setBusy(true);
    try {
      await api.patch(`/events/${attending.id}/attendance`, { actualAttendance: Number(attendance) });
      addToast(t("events.attendanceSaved"), "success");
      setAttending(null);
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  const filtered = !!(list.query || type || status || place.presbyteryId || place.parishId);
  const shiftMonth = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  const calendar = () => {
    const year = month.getFullYear();
    const m = month.getMonth();
    const days = new Date(year, m + 1, 0).getDate();
    const lead = new Date(year, m, 1).getDay();
    const now = new Date();
    const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
    while (cells.length % 7) cells.push(null);
    return (
      <div className="grid grid-cols-7 border-l border-t border-line-soft">
        {WEEKDAYS.map((k) => (
          <div key={k} className="border-b border-r border-line-soft bg-paper px-2 py-1.5 text-sm font-medium text-ink-2">
            {t(k)}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`x${i}`} className="min-h-24 border-b border-r border-line-soft bg-paper/50" />;
          const dayEvents = monthEvents.filter((e) => {
            const s = new Date(e.startDate);
            return s.getDate() === d && s.getMonth() === m && s.getFullYear() === year;
          });
          const isToday = now.getDate() === d && now.getMonth() === m && now.getFullYear() === year;
          return (
            <div key={d} className="group min-h-24 border-b border-r border-line-soft p-1.5">
              <div className="mb-1 flex items-center justify-between">
                <span className={cn("figures flex h-6 w-6 items-center justify-center rounded-full text-sm", isToday ? "bg-brand text-on-brand" : "text-ink-2")}>
                  {d}
                </span>
                {can("CREATE") && (
                  <button
                    type="button"
                    onClick={() => openNew(new Date(year, m, d))}
                    aria-label={t("events.addAnEvent")}
                    className="rounded p-0.5 text-ink-3 opacity-0 hover:text-brand focus:opacity-100 group-hover:opacity-100"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1">
                {dayEvents.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => (can("UPDATE") ? openEdit(e) : undefined)}
                    className="w-full truncate rounded border-l-2 border-brand bg-brand-tint px-1.5 py-0.5 text-left text-sm text-ink hover:bg-brand/10"
                  >
                    <span className="figures text-ink-2">{time(e.startDate)}</span> {e.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <AppShell
      title={t("events.events")}
      subtitle={t("events.theChurchCalendarAndAttendance")}
      actions={
        <>
          <Segmented
            label={t("events.events")}
            value={view}
            onChange={setView}
            items={[
              { value: "list", label: t("events.list") },
              { value: "calendar", label: t("events.calendar") },
            ]}
          />
          {can("CREATE") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => openNew()}>
              {t("events.addAnEvent")}
            </Button>
          )}
        </>
      }
    >
      {view === "list" ? (
        <Panel flush>
          <Toolbar>
            <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchEvents")} className="md:w-80" />
            <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
            <Select value={type} onChange={(e) => setType(e.target.value)} aria-label={t("events.kindOfEvent")} className="md:w-48">
              <option value="">{t("list.allTypes")}</option>
              {enumOptions("eventType").map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("events.status")} className="md:w-44">
              <option value="">{t("list.allStatuses")}</option>
              {enumOptions("eventStatus").map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </Toolbar>
          <Table phoneHide={[2, 3, 4, 5, 6]} label={t("events.events")}>
            <THead>
              <Th>{t("events.event")}</Th>
              <Th>{t("field.date")}</Th>
              <Th>{t("events.place")}</Th>
              <Th align="right">{t("events.expectedPeople")}</Th>
              <Th align="right">{t("events.actualPeople")}</Th>
              <Th>{t("events.status")}</Th>
              <Th><span className="sr-only">{t("common.actions")}</span></Th>
            </THead>
            <TBody>
              {list.loading && !list.items.length ? (
                <TableState colSpan={7} loading />
              ) : !list.items.length ? (
                <TableState
                  colSpan={7}
                  empty={
                    filtered ? (
                      t("common.noResults")
                    ) : (
                      <EmptyState
                        icon={<CalendarDays />}
                        title={t("list.noEvents")}
                        action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={() => openNew()}>{t("events.addAnEvent")}</Button>}
                      />
                    )
                  }
                />
              ) : (
                list.items.map((e) => (
                  <Tr key={e.id}>
                    <Td>
                      <div className="font-medium">{e.title}</div>
                      <div className="text-sm text-ink-2">{tEnum("eventType", e.type)}</div>
                      <PhoneOnly><span>{fmtDate(e.startDate)} {time(e.startDate)}</span><Badge tone={statusTone(e.status)}>{tEnum("eventStatus", e.status)}</Badge></PhoneOnly>
                    </Td>
                    <Td>
                      <div>{fmtDate(e.startDate)}</div>
                      <div className="figures text-sm text-ink-2">{time(e.startDate)}</div>
                    </Td>
                    <Td>
                      <div>{e.location || <span className="text-ink-3">{t("events.placeToBeConfirmed")}</span>}</div>
                      <div className="text-sm text-ink-2">{e.parish?.name ?? t("events.wholeChurchSeveralParishes")}</div>
                    </Td>
                    <Td align="right">{e.expectedAttendance ? fmtNum(e.expectedAttendance) : "—"}</Td>
                    <Td align="right">{e.actualAttendance != null ? fmtNum(e.actualAttendance) : "—"}</Td>
                    <Td>
                      <Badge tone={statusTone(e.status)}>{tEnum("eventStatus", e.status)}</Badge>
                    </Td>
                    <Td>
                      <RowActions
                        onEdit={can("UPDATE") ? () => openEdit(e) : undefined}
                        onDelete={can("DELETE") ? () => setToDelete(e) : undefined}
                      >
                        {can("UPDATE") && new Date(e.startDate) <= new Date() && (
                          <IconButton
                            label={t("events.recordAttendance")}
                            size="sm"
                            onClick={() => {
                              setAttending(e);
                              setAttendance(e.actualAttendance != null ? String(e.actualAttendance) : "");
                            }}
                          >
                            <UserCheck className="h-4 w-4" />
                          </IconButton>
                        )}
                      </RowActions>
                    </Td>
                  </Tr>
                ))
              )}
            </TBody>
          </Table>
          <Pagination {...list.pager} />
        </Panel>
      ) : (
        <Panel
          flush
          title={`${monthName(month.getMonth(), getLang())} ${month.getFullYear()}`}
          actions={
            <div className="flex items-center gap-1">
              <IconButton label={t("events.previousMonth")} size="sm" onClick={() => shiftMonth(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </IconButton>
              <Button variant="ghost" size="sm" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>
                {t("events.today")}
              </Button>
              <IconButton label={t("events.nextMonth")} size="sm" onClick={() => shiftMonth(1)}>
                <ChevronRight className="h-4 w-4" />
              </IconButton>
            </div>
          }
        >
          {monthLoading && !monthEvents.length ? <Loading /> : calendar()}
        </Panel>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? t("events.editEvent") : t("events.addAnEvent")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("events.saveEvent")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("events.event")}>
            <Field label={t("events.title")} required>
              <Input value={form.title} onChange={set("title")} placeholder={t("events.eGParishCouncilMarch2026")} required />
            </Field>
            <FieldRow>
              <Field label={t("events.kindOfEvent")}>
                <Select value={form.type} onChange={set("type")}>
                  {enumOptions("eventType").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("events.status")}>
                <Select value={form.status} onChange={set("status")}>
                  {enumOptions("eventStatus").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            </FieldRow>
            <Field label={t("common.description")}>
              <Textarea value={form.description} onChange={set("description")} />
            </Field>
          </FieldGroup>

          <FieldGroup title={t("events.whenAndWhere")}>
            <FieldRow>
              <Field label={t("events.starts")} required>
                <Input type="datetime-local" value={form.startDate} onChange={set("startDate")} required />
              </Field>
              <Field label={t("events.ends")}>
                <Input type="datetime-local" value={form.endDate} onChange={set("endDate")} min={form.startDate || undefined} />
              </Field>
            </FieldRow>
            <Checkbox label={t("events.repeats")} checked={form.isRecurring} onChange={set("isRecurring")} />
            <Field label={t("events.place")}>
              <Input value={form.location} onChange={set("location")} placeholder={t("events.addressOrLinkForAnOnline")} />
            </Field>
            <PlaceFields
              places={places}
              presbyteryId={form.presbyteryId}
              parishId={form.parishId}
              communityId={form.communityId}
              community={!!form.parishId}
              parishRequired={false}
              parishLabel={t("events.parish")}
              parishEmpty={t("events.wholeChurchSeveralParishes")}
              onChange={(v) => setForm((f) => ({ ...f, presbyteryId: v.presbyteryId, parishId: v.parishId, communityId: v.communityId ?? "" }))}
            />
          </FieldGroup>

          <FieldGroup title={t("events.programmeNotes")}>
            <FieldRow>
              <Field label={t("events.speakersOrMinistersSeparateNamesWith")}>
                <Input value={form.speakers} onChange={set("speakers")} placeholder={t("events.eGRevJeanMugaboPastor")} />
              </Field>
              <Field label={t("events.expectedPeople")}>
                <Input type="number" min={0} value={form.expectedAttendance} onChange={set("expectedAttendance")} />
              </Field>
            </FieldRow>
            <Field label={t("field.notes")}>
              <Textarea value={form.notes} onChange={set("notes")} />
            </Field>
          </FieldGroup>
        </div>
      </Modal>

      <Modal
        open={!!attending}
        onClose={() => setAttending(null)}
        title={t("events.recordAttendance")}
        description={attending ? `${attending.title}, ${fmtDate(attending.startDate)}` : undefined}
        size="sm"
        onSubmit={saveAttendance}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAttending(null)}>{t("common.discard")}</Button>
            <Button type="submit" loading={busy}>{t("events.recordAttendance")}</Button>
          </>
        }
      >
        <Field label={t("events.actualPeople")} required>
          <Input type="number" min={0} value={attendance} onChange={(e) => setAttendance(e.target.value)} required autoFocus />
        </Field>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        title={t("events.deleteEvent")}
        message={t("events.deleteThisEventFromTheCalendar")}
        confirmLabel={t("events.deleteEvent")}
        loading={busy}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </AppShell>
  );
}
