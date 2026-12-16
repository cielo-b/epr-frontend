"use client";

import { useEffect, useMemo, useState } from "react";
import { Field, FieldRow, Input, SearchSelect } from "@/components/ui";
import api from "@/lib/api";
import { authService } from "@/lib/auth";
import { t, tEnum } from "@/lib/i18n";

export type PersonAccount = {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
  email: string;
  phone?: string | null;
};

/** One request per presbytery for the whole page. */
const cache = new Map<string, Promise<PersonAccount[]>>();
export function usePeople(presbyteryId?: string) {
  const [rows, setRows] = useState<PersonAccount[]>([]);
  useEffect(() => {
    if (!presbyteryId || !authService.can("USERS", "VIEW")) return setRows([]);
    let live = true;
    if (!cache.has(presbyteryId)) {
      cache.set(
        presbyteryId,
        api.get<PersonAccount[]>("/users/people", { params: { presbyteryId } }).then((r) => r.data).catch(() => {
          cache.delete(presbyteryId);
          return [];
        }),
      );
    }
    cache.get(presbyteryId)!.then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [presbyteryId]);
  return rows;
}

export type PersonValue = { id: string; name: string; phone?: string; email?: string };

/**
 * A leader of a presbytery, parish, community or local church: chosen from the accounts of
 * that presbytery, so messages reach them and their contacts stay current. Someone without
 * an account yet can still be typed in.
 */
export function PersonField({
  label,
  presbyteryId,
  value,
  onChange,
  withContacts = false,
  placeholder,
  disabledHint,
}: {
  label: string;
  presbyteryId?: string;
  value: PersonValue;
  onChange: (v: PersonValue) => void;
  /** Also edit the phone and email when the name is typed. */
  withContacts?: boolean;
  placeholder?: string;
  /** Why the picker is off (e.g. the unit is not saved yet). */
  disabledHint?: string;
}) {
  const people = usePeople(disabledHint ? undefined : presbyteryId);
  const canPick = authService.can("USERS", "VIEW") && !disabledHint;
  const [typed, setTyped] = useState(() => !value.id && !!value.name);
  const options = useMemo(
    () => people.map((p) => ({ value: p.id, label: `${p.firstName} ${p.lastName}`, detail: tEnum("role", p.role) })),
    [people],
  );
  const chosen = people.find((p) => p.id === value.id);

  if (!canPick || typed) {
    return (
      <>
        <Field
          label={label}
          hint={
            disabledHint ??
            (canPick && (
              <button type="button" className="text-brand underline-offset-2 hover:underline" onClick={() => { setTyped(false); onChange({ ...value, id: "" }); }}>
                {t("people.chooseAccountInstead")}
              </button>
            ))
          }
        >
          <Input value={value.name} onChange={(e) => onChange({ ...value, id: "", name: e.target.value })} placeholder={placeholder} />
        </Field>
        {withContacts && (
          <FieldRow>
            <Field label={t("field.phone")}>
              <Input type="tel" value={value.phone ?? ""} onChange={(e) => onChange({ ...value, phone: e.target.value })} placeholder="+250 7…" />
            </Field>
            <Field label={t("field.email")}>
              <Input type="email" value={value.email ?? ""} onChange={(e) => onChange({ ...value, email: e.target.value })} />
            </Field>
          </FieldRow>
        )}
      </>
    );
  }

  const contact = chosen ? [chosen.email, chosen.phone].filter(Boolean).join(" · ") : value.id ? [value.email, value.phone].filter(Boolean).join(" · ") : "";
  return (
    <Field
      label={label}
      hint={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {contact && <span>{contact}</span>}
          {!presbyteryId ? (
            <span>{t("parishes.chooseThePresbyteryFirst")}</span>
          ) : !people.length ? (
            <span>{t("people.noAccounts")}</span>
          ) : null}
          <button type="button" className="text-brand underline-offset-2 hover:underline" onClick={() => { setTyped(true); onChange({ ...value, id: "" }); }}>
            {t("people.typeInstead")}
          </button>
        </span>
      }
    >
      <SearchSelect
        value={value.id}
        onChange={(id) => {
          const p = people.find((x) => x.id === id);
          onChange(p ? { id, name: `${p.firstName} ${p.lastName}`, email: p.email, phone: p.phone ?? value.phone } : { ...value, id: "" });
        }}
        options={options}
        emptyLabel={t("people.nobody")}
        placeholder={value.name && !value.id ? value.name : t("people.searchAccount")}
        disabled={!presbyteryId}
      />
    </Field>
  );
}
