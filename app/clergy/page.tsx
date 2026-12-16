"use client";

import { useEffect, useState } from "react";
import { ArrowRightLeft, Award, History, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DataTransfer, RowActions } from "@/components/DataTransfer";
import { PlaceFields, PlaceFilters } from "@/components/PlaceFields";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FieldGroup,
  FieldRow,
  Figures,
  IconButton,
  Input,
  Modal,
  Pagination,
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
import { apiError, clean } from "@/lib/forms";
import { enumOptions, fmtDate, fmtNum, t, tEnum } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { usePagedList } from "@/lib/usePagedList";
import { usePlaces } from "@/lib/usePlaces";

interface Posting {
  position: string;
  location: string;
  startDate: string;
  endDate: string;
}

interface Clergy {
  id: string;
  clergyNumber: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  rank: string;
  status: string;
  phone?: string;
  email?: string;
  parishId?: string;
  presbyteryId?: string;
  currentAssignment?: string;
  ordinationDate?: string;
  dateOfBirth?: string;
  previousAssignments?: Posting[];
  parish?: { name: string };
  presbytery?: { name: string };
}

type Stats = { total: number; byRank: { rank: string; count: string }[] };

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  firstName: "",
  lastName: "",
  middleName: "",
  rank: "pastor",
  status: "active",
  phone: "",
  email: "",
  parishId: "",
  presbyteryId: "",
  ordinationDate: "",
  currentAssignment: "",
  dateOfBirth: "",
};

export default function ClergyPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const [rank, setRank] = useState("");
  const [status, setStatus] = useState("");
  const [place, setPlace] = useState({ presbyteryId: "", parishId: "" });
  const list = usePagedList<Clergy>("/clergy", { enabled: !!user, filters: { rank, status, ...place } });
  const places = usePlaces(!!user);
  const [stats, setStats] = useState<Stats | null>(null);

  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNumber, setEditingNumber] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [moving, setMoving] = useState<Clergy | null>(null);
  const [move, setMove] = useState({ newParishId: "", newPresbyteryId: "", newAssignment: "", transferDate: today() });
  const [history, setHistory] = useState<Clergy | null>(null);
  const [toDeactivate, setToDeactivate] = useState<Clergy | null>(null);
  const [busy, setBusy] = useState(false);

  const loadStats = () => api.get("/clergy/statistics").then((r) => setStats(r.data)).catch(() => undefined);

  useEffect(() => {
    if (!user) return;
    loadStats();
  }, [user]);

  const reload = () => {
    list.reload();
    loadStats();
  };

  const can = (action: string) => authService.can("CLERGY", action);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openNew = () => {
    setEditingId(null);
    setForm({ ...EMPTY, presbyteryId: place.presbyteryId, parishId: place.parishId });
    setFormOpen(true);
  };

  const openEdit = (c: Clergy) => {
    setEditingId(c.id);
    setEditingNumber(c.clergyNumber);
    setForm(
      Object.fromEntries(
        Object.keys(EMPTY).map((k) => {
          const v = (c as any)[k] ?? "";
          return [k, k.endsWith("Date") || k === "dateOfBirth" ? String(v).slice(0, 10) : v];
        }),
      ) as typeof EMPTY,
    );
    setFormOpen(true);
  };

  const openMove = (c: Clergy) => {
    setMoving(c);
    setMove({ newParishId: "", newPresbyteryId: "", newAssignment: "", transferDate: today() });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) await api.patch(`/clergy/${editingId}`, clean(form));
      else await api.post("/clergy", clean(form));
      addToast(editingId ? t("clergy.ministerSDetailsSaved") : t("clergy.ministerAddedToTheRegister"), "success");
      setFormOpen(false);
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const transfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moving) return;
    setBusy(true);
    try {
      await api.patch(`/clergy/${moving.id}/transfer`, clean(move));
      addToast(t("clergy.transferRecorded"), "success");
      setMoving(null);
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async () => {
    if (!toDeactivate) return;
    setBusy(true);
    try {
      await api.delete(`/clergy/${toDeactivate.id}`);
      addToast(t("clergy.ministerMarkedAsNoLongerActive"), "success");
      setToDeactivate(null);
      reload();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  const filtered = !!(list.query || rank || status || place.presbyteryId || place.parishId);
  const name = (c: Clergy) => [c.firstName, c.middleName, c.lastName].filter(Boolean).join(" ");

  return (
    <AppShell
      title={t("clergy.clergy")}
      subtitle={t("clergy.ministersOfTheChurchAndWhere")}
      actions={
        <>
          <DataTransfer module="clergy" onImported={reload} canImport={can("UPLOAD")} canExport={can("DOWNLOAD")} filters={{ rank, status, ...place }} />
          {can("CREATE") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>
              {t("clergy.addAMinister")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {stats && (
          <Figures
            items={[
              { label: t("clergy.total"), value: fmtNum(stats.total) },
              ...stats.byRank.map((r) => ({ label: tEnum("clergyRank", r.rank), value: fmtNum(Number(r.count)) })),
            ]}
          />
        )}

        <Panel flush>
          <Toolbar>
            <SearchInput value={list.query} onChange={list.setQuery} placeholder={t("list.searchClergy")} className="md:w-80" />
            <PlaceFilters places={places} value={place} onChange={(v) => setPlace({ presbyteryId: v.presbyteryId, parishId: v.parishId })} />
            <Select value={rank} onChange={(e) => setRank(e.target.value)} aria-label={t("clergy.rank")} className="md:w-44">
              <option value="">{t("clergy.allRanks")}</option>
              {enumOptions("clergyRank").map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("common.status")} className="md:w-44">
              <option value="">{t("list.allStatuses")}</option>
              {enumOptions("clergyStatus").map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </Toolbar>
          <Table phoneHide={[2, 3, 4, 5]} label={t("clergy.clergy")}>
            <THead>
              <Th>{t("clergy.minister")}</Th>
              <Th>{t("clergy.rank")}</Th>
              <Th>{t("clergy.currentPosting")}</Th>
              <Th>{t("clergy.dateOfOrdination")}</Th>
              <Th>{t("members.contact")}</Th>
              <Th>{t("common.status")}</Th>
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
                        icon={<Award />}
                        title={t("list.noClergy")}
                        action={can("CREATE") && <Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{t("clergy.addAMinister")}</Button>}
                      />
                    )
                  }
                />
              ) : (
                list.items.map((c) => (
                  <Tr key={c.id}>
                    <Td>
                      <div className="font-medium">{name(c)}</div>
                      <div className="text-sm text-ink-3">{c.clergyNumber}</div>
                      <PhoneOnly>{tEnum("clergyRank", c.rank)}</PhoneOnly>
                    </Td>
                    <Td>{tEnum("clergyRank", c.rank)}</Td>
                    <Td>
                      {c.parish?.name || c.presbytery?.name ? (
                        <>
                          <div>{c.parish?.name ?? c.presbytery?.name}</div>
                          {c.currentAssignment && <div className="text-sm text-ink-2">{c.currentAssignment}</div>}
                        </>
                      ) : (
                        <span className="text-ink-3">{t("clergy.noCurrentPosting")}</span>
                      )}
                    </Td>
                    <Td className="text-ink-2">{c.ordinationDate ? fmtDate(c.ordinationDate) : "—"}</Td>
                    <Td>
                      <div>{c.phone || <span className="text-ink-3">—</span>}</div>
                      {c.email && <div className="text-sm text-ink-2">{c.email}</div>}
                    </Td>
                    <Td>
                      <Badge tone={statusTone(c.status)}>{tEnum("clergyStatus", c.status)}</Badge>
                    </Td>
                    <Td>
                      <RowActions
                        onEdit={can("UPDATE") ? () => openEdit(c) : undefined}
                        onDelete={can("DELETE") ? () => setToDeactivate(c) : undefined}
                        deleteLabel={t("common.deactivate")}
                      >
                        <IconButton label={t("clergy.history")} size="sm" onClick={() => setHistory(c)}>
                          <History className="h-4 w-4" />
                        </IconButton>
                        {can("UPDATE") && (
                          <IconButton label={t("clergy.transfer")} size="sm" onClick={() => openMove(c)}>
                            <ArrowRightLeft className="h-4 w-4" />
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
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? t("clergy.editMinister") : t("clergy.addAMinister")}
        description={editingId ? editingNumber : t("codes.clergyAuto")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{editingId ? t("clergy.save") : t("clergy.addAMinister")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <FieldGroup title={t("clergy.registerEntry")}>
            <FieldRow cols={3}>
              <Field label={t("common.firstName")} required>
                <Input value={form.firstName} onChange={set("firstName")} required />
              </Field>
              <Field label={t("clergy.otherName")}>
                <Input value={form.middleName} onChange={set("middleName")} />
              </Field>
              <Field label={t("common.lastName")} required>
                <Input value={form.lastName} onChange={set("lastName")} required />
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("clergy.rank")} required>
                <Select value={form.rank} onChange={set("rank")}>
                  {enumOptions("clergyRank").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("common.status")}>
                <Select value={form.status} onChange={set("status")}>
                  {enumOptions("clergyStatus").map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("common.dateOfBirth")}>
                <Input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} max={today()} />
              </Field>
              <Field label={t("clergy.dateOfOrdination")}>
                <Input type="date" value={form.ordinationDate} onChange={set("ordinationDate")} max={today()} />
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label={t("field.phone")}>
                <Input type="tel" value={form.phone} onChange={set("phone")} placeholder="+250 7…" />
              </Field>
              <Field label={t("field.email")}>
                <Input type="email" value={form.email} onChange={set("email")} />
              </Field>
            </FieldRow>
          </FieldGroup>

          <FieldGroup title={t("clergy.currentPosting")}>
            <PlaceFields
              places={places}
              presbyteryId={form.presbyteryId}
              parishId={form.parishId}
              parishRequired={false}
              parishLabel={t("clergy.parishWhereTheyServe")}
              parishEmpty={t("clergy.noParish")}
              onChange={(v) => setForm((f) => ({ ...f, presbyteryId: v.presbyteryId, parishId: v.parishId }))}
            />
            <Field label={t("field.position")}>
              <Input value={form.currentAssignment} onChange={set("currentAssignment")} />
            </Field>
          </FieldGroup>
        </div>
      </Modal>

      <Modal
        open={!!moving}
        onClose={() => setMoving(null)}
        title={moving ? t("clergy.transferOf", { 0: name(moving) }) : ""}
        description={t("clergy.moveAMinisterToANew")}
        onSubmit={transfer}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMoving(null)}>{t("common.discard")}</Button>
            <Button type="submit" loading={busy}>{t("clergy.recordTransfer")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <PlaceFields
            places={places}
            presbyteryId={move.newPresbyteryId}
            parishId={move.newParishId}
            parishRequired={false}
            parishEmpty={t("clergy.noParish")}
            onChange={(v) => setMove((m) => ({ ...m, newPresbyteryId: v.presbyteryId, newParishId: v.parishId }))}
          />
          <FieldRow>
            <Field label={t("clergy.newPosting")} required>
              <Input value={move.newAssignment} onChange={(e) => setMove((m) => ({ ...m, newAssignment: e.target.value }))} required />
            </Field>
            <Field label={t("clergy.startingOn")} required>
              <Input type="date" value={move.transferDate} onChange={(e) => setMove((m) => ({ ...m, transferDate: e.target.value }))} required />
            </Field>
          </FieldRow>
        </div>
      </Modal>

      <Modal open={!!history} onClose={() => setHistory(null)} title={history ? t("clergy.historyOf", { 0: name(history) }) : ""} size="lg">
        {history?.previousAssignments?.length ? (
          <Table label={t("clergy.pastPostings")}>
            <THead>
              <Th>{t("field.position")}</Th>
              <Th>{t("field.place")}</Th>
              <Th>{t("field.from")}</Th>
              <Th>{t("field.to")}</Th>
            </THead>
            <TBody>
              {history.previousAssignments.map((p, i) => (
                <Tr key={i}>
                  <Td>{p.position}</Td>
                  <Td>{p.location}</Td>
                  <Td>{fmtDate(p.startDate)}</Td>
                  <Td>{fmtDate(p.endDate)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState icon={<History />} title={t("clergy.noPastPostingsRecorded")} />
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDeactivate}
        title={t("clergy.markMinisterAsNoLongerActive")}
        message={t("clergy.markThisMinisterAsNoLonger")}
        confirmLabel={t("common.deactivate")}
        loading={busy}
        onConfirm={deactivate}
        onCancel={() => setToDeactivate(null)}
      />
    </AppShell>
  );
}
