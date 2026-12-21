"use client";

import { t } from "@/lib/i18n";
import { labelOf, type RegisterField } from "@/lib/rules";
import { Field, FieldRow, Input, Select } from "./ui";

/**
 * The extra register fields the Synod added in Settings → Church rules (for example a
 * "Choir" or "Mutuelle number" column). Values are kept in the member's `extra`.
 */
export function RegisterFields({
  fields,
  value,
  onChange,
}: {
  fields: RegisterField[];
  value: Record<string, any>;
  onChange: (v: Record<string, any>) => void;
}) {
  if (!fields.length) return null;
  const set = (key: string, v: any) => onChange({ ...value, [key]: v === "" ? undefined : v });
  return (
    <FieldRow>
      {fields.map((f) => {
        const v = value?.[f.key] ?? "";
        return (
          <Field key={f.key} label={labelOf(f.label)} required={f.required}>
            {f.type === "choice" ? (
              <Select value={v} onChange={(e) => set(f.key, e.target.value)} required={f.required}>
                <option value="">{t("rules.choose")}</option>
                {(f.options ?? []).filter((o) => o.active || o.code === v).map((o) => (
                  <option key={o.code} value={o.code}>{labelOf(o.label)}</option>
                ))}
              </Select>
            ) : f.type === "yesno" ? (
              <Select
                value={v === true ? "yes" : v === false ? "no" : ""}
                onChange={(e) => set(f.key, e.target.value === "" ? "" : e.target.value === "yes")}
                required={f.required}
              >
                <option value="">{t("rules.choose")}</option>
                <option value="yes">{t("rules.yes")}</option>
                <option value="no">{t("rules.no")}</option>
              </Select>
            ) : (
              <Input
                type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                value={v}
                onChange={(e) => set(f.key, f.type === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value)}
                required={f.required}
              />
            )}
          </Field>
        );
      })}
    </FieldRow>
  );
}

/** A stored extra value as text, for tables and detail views. */
export function extraText(f: RegisterField, v: any): string {
  if (v === undefined || v === null || v === "") return "";
  if (f.type === "yesno") return v ? t("rules.yes") : t("rules.no");
  if (f.type === "choice") return labelOf(f.options?.find((o) => o.code === v)?.label) || String(v);
  return String(v);
}
