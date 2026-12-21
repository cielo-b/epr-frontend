"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Lang, initialLang, fill, formatDate, formatMoney, formatNumber, monthName } from "./core";
import { en } from "./messages/en";
import { fr } from "./messages/fr";
import { rw } from "./messages/rw";
import { ENUMS, HIDDEN } from "./enums";

const CATALOGS: Record<Lang, any> = { en, fr, rw };

function lookup(catalog: any, key: string): string | undefined {
  const v = key.split(".").reduce((o, k) => (o == null ? o : o[k]), catalog);
  return typeof v === "string" ? v : undefined;
}

export interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Text for a key such as "members.title"; {name} placeholders are filled from vars. */
  t: (key: string, vars?: Record<string, string | number | null | undefined>) => string;
  /** Label for a stored value, e.g. tEnum("memberStatus", "active"). */
  tEnum: (group: string, value: string | null | undefined) => string;
  /** Options for a select: [{ value, label }] in the current language. */
  options: (group: string) => { value: string; label: string }[];
  date: (v: string | Date | null | undefined, withTime?: boolean) => string;
  money: (v: number | string | null | undefined, currency?: string) => string;
  num: (v: number | string | null | undefined) => string;
  month: (index: number) => string;
}

const Ctx = createContext<I18n | null>(null);

/**
 * The current language, readable outside React (event handlers, toasts, helpers).
 * The provider re-mounts the page when it changes, so text rendered with t() is always current.
 */
let current: Lang = "en";

function make(lang: Lang, setLang: (l: Lang) => void): I18n {
  const t = (key: string, vars?: Record<string, string | number | null | undefined>) => {
    const text = lookup(CATALOGS[lang], key) ?? lookup(en, key);
    if (text === undefined) {
      if (process.env.NODE_ENV !== "production") console.warn(`[i18n] missing key: ${key}`);
      return key;
    }
    return fill(text, vars);
  };
  const tEnum = (group: string, v: string | null | undefined) => {
    if (!v) return "";
    const entry = ENUMS[group]?.[v] ?? ENUMS[group]?.[v.toLowerCase()] ?? ENUMS[group]?.[v.toUpperCase()];
    return entry ? entry[lang] : v;
  };
  return {
    lang,
    setLang,
    t,
    tEnum,
    options: (group) => Object.entries(ENUMS[group] ?? {}).filter(([value]) => !HIDDEN[group]?.has(value)).map(([value, label]) => ({ value, label: label[lang] })),
    date: (v, withTime) => formatDate(v, lang, withTime),
    money: (v, currency) => formatMoney(v, lang, currency),
    num: (v) => formatNumber(v, lang),
    month: (i) => monthName(i, lang),
  };
}

const noop = () => undefined;
export const t: I18n["t"] = (key, vars) => make(current, noop).t(key, vars);
export const tEnum: I18n["tEnum"] = (group, v) => make(current, noop).tEnum(group, v);
export const enumOptions: I18n["options"] = (group) => make(current, noop).options(group);
export const fmtDate: I18n["date"] = (v, withTime) => formatDate(v, current, withTime);
export const fmtMoney: I18n["money"] = (v, currency) => formatMoney(v, current, currency);
export const fmtNum: I18n["num"] = (v) => formatNumber(v, current);
export const getLang = () => current;

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const l = initialLang();
    current = l;
    setLangState(l);
    setReady(true);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = make(lang, () => undefined).t("meta.title");
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem("lang", l);
    current = l;
    setLangState(l);
    window.dispatchEvent(new CustomEvent("langchange", { detail: l }));
  }, []);

  const value = useMemo<I18n>(() => make(lang, setLang), [lang, setLang]);

  // Nothing is shown until the saved language is known, so pages never flash in the wrong language.
  if (!ready) return null;
  return (
    <Ctx.Provider value={value}>
      <React.Fragment key={lang}>{children}</React.Fragment>
    </Ctx.Provider>
  );
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}

export type { Lang } from "./core";
