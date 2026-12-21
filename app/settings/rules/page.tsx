"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Plus, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  Badge,
  Button,
  Checkbox,
  Field,
  FieldGroup,
  FieldRow,
  IconButton,
  Input,
  Modal,
  Notice,
  Panel,
  Select,
  TBody,
  THead,
  Table,
  TableState,
  Tabs,
  Td,
  Textarea,
  Th,
  Tr,
} from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { downloadFile } from "@/lib/files";
import { apiError } from "@/lib/forms";
import { enumOptions, t, tEnum } from "@/lib/i18n";
import { labelOf, loadRules, useRules, type CertificateRules, type ChurchRules, type Choice, type RegisterField, type Tri } from "@/lib/rules";
import { useCurrentUser } from "@/lib/useCurrentUser";

type Tab = "categories" | "gifts" | "fields" | "certificate";
const LANGS = ["en", "fr", "rw"] as const;
const SERVICES = ["baptism", "confirmation", "marriage", "holy_communion", "funeral"] as const;
const BLANK: Tri = { en: "", fr: "", rw: "" };

/** A stored code made from the name: "Mutuelle number" → "mutuelle_number". Never typed by hand. */
function codeFrom(label: Partial<Tri>, taken: string[]) {
  const base =
    (label.en || label.fr || label.rw || "item")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^(\d)/, "x$1")
      .slice(0, 34) || "item";
  let code = /^[a-z]/.test(base) && base.length > 1 ? base : `x_${base}`;
  for (let i = 2; taken.includes(code); i++) code = `${base}_${i}`;
  return code;
}

/** The three language versions of one text, side by side. */
function TriInput({ label, value, onChange, required, long, hints, note }: { label: string; value: Partial<Tri>; onChange: (v: Tri) => void; required?: boolean; long?: boolean; hints?: Partial<Tri>; note?: string }) {
  const v = { ...BLANK, ...value };
  return (
    <FieldGroup title={label}>
      <FieldRow cols={long ? 2 : 3} className={long ? "sm:grid-cols-1" : undefined}>
        {LANGS.map((l) => (
          <Field key={l} label={t(`rules.lang.${l}`)} required={required && l === "en"}>
            {long ? (
              <Textarea value={v[l]} onChange={(e) => onChange({ ...v, [l]: e.target.value })} rows={2} placeholder={hints?.[l]} />
            ) : (
              <Input value={v[l]} onChange={(e) => onChange({ ...v, [l]: e.target.value })} required={required && l === "en"} placeholder={hints?.[l]} />
            )}
          </Field>
        ))}
      </FieldRow>
      {note && <p className="text-sm text-ink-3">{note}</p>}
    </FieldGroup>
  );
}

/**
 * Lists and wording EPR decides for itself, changed here by the Synod office without a programmer:
 * membership categories, kinds of gift, extra register fields, and certificate wording and seal.
 */
export default function ChurchRulesPage() {
  const user = useCurrentUser();
  const { addToast } = useToast();
  const { rules, setRules } = useRules();
  const [tab, setTab] = useState<Tab>("categories");
  const [saving, setSaving] = useState(false);
  const canEdit = authService.can("SETTINGS", "UPDATE") && !user?.presbyteryId && !user?.parishId;

  useEffect(() => {
    loadRules(true).then(setRules).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const put = async (patch: Partial<ChurchRules>, done?: () => void) => {
    setSaving(true);
    try {
      const { data } = await api.put<ChurchRules>("/church-rules", patch);
      setRules(data);
      addToast(t("rules.saved"), "success");
      done?.();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <AppShell title={t("rules.title")} subtitle={t("rules.subtitle")}>
      <div className="flex flex-col gap-5">
        {!canEdit && <Notice tone="info">{t("rules.synodOnly")}</Notice>}
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: "categories", label: t("rules.categories") },
            { value: "gifts", label: t("rules.gifts") },
            { value: "fields", label: t("rules.fields") },
            { value: "certificate", label: t("rules.certificate") },
          ]}
        />
        {!rules ? (
          <Panel><p className="text-ink-2">{t("common.loading")}</p></Panel>
        ) : tab === "categories" ? (
          <ChoiceList
            title={t("rules.categories")}
            note={t("rules.categoriesNote")}
            list={rules.memberCategories}
            canEdit={canEdit}
            saving={saving}
            onSave={(memberCategories, done) => put({ memberCategories }, done)}
          />
        ) : tab === "gifts" ? (
          <ChoiceList
            title={t("rules.gifts")}
            note={t("rules.giftsNote")}
            list={rules.contributionTypes}
            canEdit={canEdit}
            saving={saving}
            onSave={(contributionTypes, done) => put({ contributionTypes }, done)}
          />
        ) : tab === "fields" ? (
          <FieldList list={rules.memberFields} canEdit={canEdit} saving={saving} onSave={(memberFields, done) => put({ memberFields }, done)} />
        ) : (
          <Certificate value={rules.certificate} canEdit={canEdit} saving={saving} onSave={(certificate) => put({ certificate })} />
        )}
      </div>
    </AppShell>
  );
}

function ChoiceList({
  title,
  note,
  list,
  canEdit,
  saving,
  onSave,
}: {
  title: string;
  note: string;
  list: Choice[];
  canEdit: boolean;
  saving: boolean;
  onSave: (list: Choice[], done: () => void) => void;
}) {
  const [editing, setEditing] = useState<{ index: number; item: Choice } | null>(null);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const item = editing.index < 0 ? { ...editing.item, code: codeFrom(editing.item.label, list.map((c) => c.code)) } : editing.item;
    const next = editing.index < 0 ? [...list, item] : list.map((c, i) => (i === editing.index ? item : c));
    onSave(next, () => setEditing(null));
  };

  return (
    <Panel
      flush
      title={title}
      description={note}
      actions={canEdit && <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ index: -1, item: { code: "", label: { ...BLANK }, active: true } })}>{t("rules.add")}</Button>}
    >
      <Table phoneHide={[1, 2]} label={title}>
        <THead>
          <Th>{t("rules.lang.en")}</Th>
          <Th>{t("rules.lang.fr")}</Th>
          <Th>{t("rules.lang.rw")}</Th>
          <Th>{t("common.status")}</Th>
          <Th><span className="sr-only">{t("common.actions")}</span></Th>
        </THead>
        <TBody>
          {!list.length ? (
            <TableState colSpan={5} empty={t("rules.emptyList")} />
          ) : (
            list.map((c, i) => (
              <Tr key={c.code}>
                <Td>
                  <div className="font-medium">{c.label.en || "—"}</div>
                  {c.builtIn && <div className="text-sm text-ink-3">{t("rules.builtIn")}</div>}
                </Td>
                <Td>{c.label.fr || "—"}</Td>
                <Td>{c.label.rw || "—"}</Td>
                <Td><Badge tone={c.active ? "ok" : "neutral"}>{c.active ? t("rules.inUse") : t("rules.hidden")}</Badge></Td>
                <Td align="right">
                  {canEdit && <Button size="sm" variant="ghost" onClick={() => setEditing({ index: i, item: { ...c, label: { ...BLANK, ...c.label } } })}>{t("common.edit")}</Button>}
                </Td>
              </Tr>
            ))
          )}
        </TBody>
      </Table>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing && editing.index >= 0 ? t("rules.editChoice") : t("rules.addChoice")}
        description={t("rules.choiceNote")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("common.saveChanges")}</Button>
          </>
        }
      >
        {editing && (
          <div className="flex flex-col gap-5">
            <TriInput label={t("rules.name")} value={editing.item.label} required onChange={(label) => setEditing({ ...editing, item: { ...editing.item, label } })} />
            <Checkbox
              label={t("rules.offerIt")}
              description={t("rules.offerItNote")}
              checked={editing.item.active}
              onChange={(e) => setEditing({ ...editing, item: { ...editing.item, active: e.target.checked } })}
            />
          </div>
        )}
      </Modal>
    </Panel>
  );
}

const FIELD_TYPES: RegisterField["type"][] = ["text", "number", "date", "yesno", "choice"];

function FieldList({ list, canEdit, saving, onSave }: { list: RegisterField[]; canEdit: boolean; saving: boolean; onSave: (l: RegisterField[], done: () => void) => void }) {
  const [editing, setEditing] = useState<{ index: number; item: RegisterField } | null>(null);
  const [options, setOptions] = useState("");

  const open = (index: number, item: RegisterField) => {
    setEditing({ index, item });
    setOptions((item.options ?? []).filter((o) => o.active).map((o) => labelOf(o.label)).join("\n"));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    let item = editing.item;
    if (item.type === "choice") {
      // One choice per line; existing choices keep their code, removed ones are hidden, not deleted.
      const names = options.split("\n").map((s) => s.trim()).filter(Boolean);
      const old = item.options ?? [];
      const kept: Choice[] = [];
      for (const n of names) {
        const found = old.find((o) => labelOf(o.label) === n || o.label.en === n);
        kept.push(found ? { ...found, active: true } : { code: codeFrom({ en: n }, [...old, ...kept].map((o) => o.code)), label: { en: n, fr: n, rw: n }, active: true });
      }
      for (const o of old) if (!kept.some((k) => k.code === o.code)) kept.push({ ...o, active: false });
      item = { ...item, options: kept };
    } else item = { ...item, options: undefined };
    if (editing.index < 0) item = { ...item, key: codeFrom(item.label, list.map((f) => f.key)) };
    const next = editing.index < 0 ? [...list, item] : list.map((f, i) => (i === editing.index ? item : f));
    onSave(next, () => setEditing(null));
  };

  return (
    <Panel
      flush
      title={t("rules.fields")}
      description={t("rules.fieldsNote")}
      actions={canEdit && <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => open(-1, { key: "", label: { ...BLANK }, type: "text", required: false, active: true })}>{t("rules.addField")}</Button>}
    >
      <Table phoneHide={[1, 2]} label={t("rules.fields")}>
        <THead>
          <Th>{t("rules.name")}</Th>
          <Th>{t("rules.kind")}</Th>
          <Th>{t("rules.requiredCol")}</Th>
          <Th>{t("common.status")}</Th>
          <Th><span className="sr-only">{t("common.actions")}</span></Th>
        </THead>
        <TBody>
          {!list.length ? (
            <TableState colSpan={5} empty={t("rules.noFields")} />
          ) : (
            list.map((f, i) => (
              <Tr key={f.key}>
                <Td>
                  <div className="font-medium">{labelOf(f.label)}</div>
                  {f.type === "choice" && <div className="text-sm text-ink-3">{(f.options ?? []).filter((o) => o.active).map((o) => labelOf(o.label)).join(", ")}</div>}
                </Td>
                <Td>{t(`rules.type.${f.type}`)}</Td>
                <Td>{f.required ? t("rules.yes") : t("rules.no")}</Td>
                <Td><Badge tone={f.active ? "ok" : "neutral"}>{f.active ? t("rules.inUse") : t("rules.hidden")}</Badge></Td>
                <Td align="right">{canEdit && <Button size="sm" variant="ghost" onClick={() => open(i, { ...f, label: { ...BLANK, ...f.label } })}>{t("common.edit")}</Button>}</Td>
              </Tr>
            ))
          )}
        </TBody>
      </Table>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing && editing.index >= 0 ? t("rules.editField") : t("rules.addField")}
        size="lg"
        onSubmit={save}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t("common.discard")}</Button>
            <Button type="submit" loading={saving}>{t("common.saveChanges")}</Button>
          </>
        }
      >
        {editing && (
          <div className="flex flex-col gap-5">
            <TriInput label={t("rules.name")} value={editing.item.label} required onChange={(label) => setEditing({ ...editing, item: { ...editing.item, label } })} />
            <Field label={t("rules.kind")}>
              <Select value={editing.item.type} onChange={(e) => setEditing({ ...editing, item: { ...editing.item, type: e.target.value as RegisterField["type"] } })} disabled={editing.index >= 0}>
                {FIELD_TYPES.map((x) => <option key={x} value={x}>{t(`rules.type.${x}`)}</option>)}
              </Select>
            </Field>
            {editing.item.type === "choice" && (
              <Field label={t("rules.choices")} hint={t("rules.choicesHint")} required>
                <Textarea value={options} onChange={(e) => setOptions(e.target.value)} rows={5} required />
              </Field>
            )}
            <Checkbox label={t("rules.required")} description={t("rules.requiredNote")} checked={editing.item.required} onChange={(e) => setEditing({ ...editing, item: { ...editing.item, required: e.target.checked } })} />
            <Checkbox label={t("rules.showField")} checked={editing.item.active} onChange={(e) => setEditing({ ...editing, item: { ...editing.item, active: e.target.checked } })} />
          </div>
        )}
      </Modal>
    </Panel>
  );
}

function Certificate({ value, canEdit, saving, onSave }: { value: CertificateRules; canEdit: boolean; saving: boolean; onSave: (c: CertificateRules) => void }) {
  const { addToast } = useToast();
  const [c, setC] = useState<CertificateRules>(value);
  const [seal, setSeal] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<string>("baptism");
  const [previewing, setPreviewing] = useState(false);
  const sealInput = useRef<HTMLInputElement>(null);

  useEffect(() => setC(value), [value]);

  const loadSeal = () => {
    api
      .get("/church-rules/seal", { responseType: "blob" })
      .then((r) => setSeal((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(r.data);
      }))
      .catch(() => setSeal(null));
  };
  useEffect(loadSeal, []);

  const uploadSeal = async (file?: File) => {
    if (!file) return;
    try {
      const body = new FormData();
      body.append("file", file);
      await api.put("/church-rules/seal", body);
      addToast(t("rules.sealSaved"), "success");
      loadSeal();
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      if (sealInput.current) sealInput.current.value = "";
    }
  };

  const removeSeal = async () => {
    try {
      await api.delete("/church-rules/seal");
      setSeal(null);
    } catch (err) {
      addToast(apiError(err), "error");
    }
  };

  const preview = async () => {
    setPreviewing(true);
    try {
      await downloadFile(`/church-rules/certificate-preview?type=${previewType}`, "specimen.pdf", true);
    } catch (err) {
      addToast(apiError(err), "error");
    } finally {
      setPreviewing(false);
    }
  };

  // The usual sentences, shown greyed in the empty boxes so EPR sees what it is replacing.
  const [standard, setStandard] = useState<Record<string, Tri> | null>(null);
  useEffect(() => {
    api.get<{ statements: Record<string, Tri> }>("/church-rules/certificate-standard").then((r) => setStandard(r.data.statements)).catch(() => undefined);
  }, []);

  const tri = (k: "churchName" | "intro" | "signatoryTitle" | "footer") => (v: Tri) => setC((x) => ({ ...x, [k]: v }));

  return (
    <div className="flex flex-col gap-5">
      <Panel title={t("rules.certificate")} description={t("rules.certificateNote")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave(c);
          }}
          className="flex flex-col gap-6"
        >
          <fieldset disabled={!canEdit} className="flex flex-col gap-6">
            <TriInput label={t("rules.churchName")} value={c.churchName} onChange={tri("churchName")} />
            <TriInput label={t("rules.intro")} value={c.intro} onChange={tri("intro")} long />
            {SERVICES.map((s) => (
              <TriInput
                key={s}
                label={t("rules.titleFor", { service: tEnum("sacramentType", s) })}
                value={c.titles?.[s] ?? {}}
                onChange={(v) => setC((x) => ({ ...x, titles: { ...x.titles, [s]: v } }))}
              />
            ))}
            {SERVICES.map((s) => (
              <TriInput
                key={`statement-${s}`}
                long
                label={t("rules.statementFor", { service: tEnum("sacramentType", s) })}
                value={c.statements?.[s] ?? {}}
                hints={standard?.[s]}
                note={t("rules.statementNote")}
                onChange={(v) => setC((x) => ({ ...x, statements: { ...(x.statements ?? {}), [s]: v } }))}
              />
            ))}
            <FieldGroup title={t("rules.signatory")}>
              <Select value={c.signatory} onChange={(e) => setC((x) => ({ ...x, signatory: e.target.value as "pastor" | "fixed" }))}>
                <option value="pastor">{t("rules.signPastor")}</option>
                <option value="fixed">{t("rules.signFixed")}</option>
              </Select>
              {c.signatory === "fixed" && (
                <Field label={t("rules.signatoryName")} required>
                  <Input value={c.signatoryName} onChange={(e) => setC((x) => ({ ...x, signatoryName: e.target.value }))} required />
                </Field>
              )}
            </FieldGroup>
            <TriInput label={t("rules.signatoryTitle")} value={c.signatoryTitle} onChange={tri("signatoryTitle")} />
            <TriInput label={t("rules.footer")} value={c.footer} onChange={tri("footer")} long />
            <Checkbox label={t("rules.showSeal")} checked={c.showSeal} onChange={(e) => setC((x) => ({ ...x, showSeal: e.target.checked }))} />
          </fieldset>
          <p className="text-sm text-ink-3">{t("rules.blankUsesDefault")}</p>
          {canEdit && <Button type="submit" loading={saving} className="self-start">{t("common.saveChanges")}</Button>}
        </form>
      </Panel>

      <Panel title={t("rules.seal")} description={t("rules.sealNote")}>
        <div className="flex flex-wrap items-center gap-4">
          {seal ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={seal} alt={t("rules.seal")} className="h-24 w-24 rounded-control border border-line object-contain" />
          ) : (
            <p className="text-ink-2">{t("rules.noSeal")}</p>
          )}
          {canEdit && (
            <>
              <input ref={sealInput} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => uploadSeal(e.target.files?.[0])} />
              <Button variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => sealInput.current?.click()}>{seal ? t("rules.replaceSeal") : t("rules.uploadSeal")}</Button>
              {seal && <IconButton label={t("rules.removeSeal")} onClick={removeSeal}><Trash2 className="h-4 w-4" /></IconButton>}
            </>
          )}
        </div>
      </Panel>

      <Panel title={t("rules.preview")} description={t("rules.previewNote")}>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t("phone.service")} className="w-56">
            <Select value={previewType} onChange={(e) => setPreviewType(e.target.value)}>
              {enumOptions("sacramentType").map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
          <Button variant="secondary" icon={<Eye className="h-4 w-4" />} loading={previewing} onClick={preview}>{t("rules.seeSpecimen")}</Button>
        </div>
      </Panel>
    </div>
  );
}
