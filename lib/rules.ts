"use client";

import { useEffect, useState } from "react";
import { cachedGet } from "@/lib/offline";
import { getLang } from "@/lib/i18n";
import { ENUMS, HIDDEN } from "@/lib/i18n/enums";

/** Lists and wording the Synod keeps in Settings → Church rules (mirrors the API's church-rules). */
export type Tri = { en: string; fr: string; rw: string };
export interface Choice { code: string; label: Tri; active: boolean; builtIn?: boolean }
export interface RegisterField { key: string; label: Tri; type: "text" | "number" | "date" | "yesno" | "choice"; options?: Choice[]; required: boolean; active: boolean }
export interface CertificateRules {
  churchName: Partial<Tri>;
  intro: Partial<Tri>;
  titles: Partial<Record<string, Partial<Tri>>>;
  /** What happened, after the name; {date} and {place} are filled in. */
  statements?: Partial<Record<string, Partial<Tri>>>;
  signatory: "pastor" | "fixed";
  signatoryName: string;
  signatoryTitle: Partial<Tri>;
  footer: Partial<Tri>;
  showSeal: boolean;
}
export interface ChurchRules {
  memberCategories: Choice[];
  contributionTypes: Choice[];
  memberFields: RegisterField[];
  certificate: CertificateRules;
}

/** A name in the reader's language, else whichever language it was written in. */
export const labelOf = (t?: Partial<Tri>) => {
  if (!t) return "";
  const l = getLang();
  return t[l] || t.en || t.fr || t.rw || "";
};

/**
 * Puts the Synod's gift kinds and member categories into the shared label lists, so every page
 * that shows or offers a kind of gift (tEnum, enumOptions) uses the names the Synod chose,
 * and hidden kinds stay readable on old records but are no longer offered.
 */
function apply(r: ChurchRules) {
  const put = (group: string, list: Choice[]) => {
    ENUMS[group] = { ...(ENUMS[group] ?? {}) };
    for (const c of list) {
      const en = c.label.en || c.label.fr || c.label.rw || c.code;
      ENUMS[group][c.code] = { en, fr: c.label.fr || en, rw: c.label.rw || en };
    }
    HIDDEN[group] = new Set(list.filter((c) => !c.active).map((c) => c.code));
  };
  put("contributionType", r.contributionTypes ?? []);
  put("memberCategory", r.memberCategories ?? []);
}

let cache: ChurchRules | null = null;

// The last rules seen on this device, so labels are right from the first render, even offline.
if (typeof window !== "undefined") {
  try {
    const kept = localStorage.getItem("epr-cache:/church-rules?");
    if (kept) apply((cache = JSON.parse(kept)));
  } catch {
    /* ignore a damaged copy */
  }
}
let loading: Promise<ChurchRules> | null = null;

export function loadRules(force = false): Promise<ChurchRules> {
  if (cache && !force) return Promise.resolve(cache);
  if (!loading || force) {
    loading = cachedGet<ChurchRules>("/church-rules").then((r) => { apply(r); return (cache = r); }).finally(() => (loading = null));
  }
  return loading;
}

export function useRules() {
  const [rules, setRules] = useState<ChurchRules | null>(cache);
  useEffect(() => {
    loadRules().then(setRules).catch(() => undefined);
  }, []);
  return {
    rules,
    categories: (rules?.memberCategories ?? []).filter((c) => c.active),
    giftTypes: (rules?.contributionTypes ?? []).filter((c) => c.active),
    fields: (rules?.memberFields ?? []).filter((f) => f.active),
    /** Name of a stored code (shown even when the choice was hidden later). */
    category: (code?: string | null) => (code ? labelOf(rules?.memberCategories.find((c) => c.code === code)?.label) || code : ""),
    giftType: (code?: string | null) => (code ? labelOf(rules?.contributionTypes.find((c) => c.code === code)?.label) || code : ""),
    setRules: (r: ChurchRules) => {
      apply(r);
      cache = r;
      setRules(r);
    },
  };
}
