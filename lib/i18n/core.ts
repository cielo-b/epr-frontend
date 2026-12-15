export type Lang = "en" | "fr" | "rw";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "rw", label: "Ikinyarwanda" },
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
];

/** A text in the three languages. */
export type Tri = Record<Lang, string>;

/** Same shape as the English catalog, with every leaf a string: missing translations fail the build. */
export type Catalog<T> = { [K in keyof T]: T[K] extends string ? string : Catalog<T[K]> };

export function storedLang(): Lang | null {
  if (typeof window === "undefined") return null;
  const v = localStorage.getItem("lang");
  return v === "en" || v === "fr" || v === "rw" ? v : null;
}

/** First visit: the browser's language if it is one of ours, else NEXT_PUBLIC_DEFAULT_LANGUAGE, else English. */
export function initialLang(): Lang {
  const stored = storedLang();
  if (stored) return stored;
  if (typeof navigator !== "undefined") {
    for (const l of navigator.languages ?? [navigator.language]) {
      const c = l.toLowerCase().split("-")[0];
      if (c === "rw" || c === "kin") return "rw";
      if (c === "fr") return "fr";
      if (c === "en") return "en";
    }
  }
  const d = process.env.NEXT_PUBLIC_DEFAULT_LANGUAGE;
  return d === "en" || d === "fr" || d === "rw" ? d : "en";
}

const RW_MONTHS = ["Mutarama", "Gashyantare", "Werurwe", "Mata", "Gicurasi", "Kamena", "Nyakanga", "Kanama", "Nzeri", "Ukwakira", "Ugushyingo", "Ukuboza"];

/** 15 March 2024 / 15 mars 2024 / 15 Werurwe 2024 (Kinyarwanda month names are written out, browsers often lack them). */
export function formatDate(value: string | Date | null | undefined, lang: Lang, withTime = false): string {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  const time = withTime ? ` ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "";
  if (lang === "rw") return `${d.getDate()} ${RW_MONTHS[d.getMonth()]} ${d.getFullYear()}${time}`;
  return d.toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) + time;
}

export function monthName(month: number, lang: Lang): string {
  if (lang === "rw") return RW_MONTHS[month];
  return new Date(2000, month, 1).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "long" });
}

export function formatNumber(n: number | string | null | undefined, lang: Lang): string {
  const v = Number(n ?? 0);
  return v.toLocaleString(lang === "fr" ? "fr-FR" : "en-US", { maximumFractionDigits: 2 });
}

/** Rwandan francs as written in each language: RWF 5,000 · 5 000 FRW · Frw 5,000. */
export function formatMoney(n: number | string | null | undefined, lang: Lang, currency = "RWF"): string {
  const amount = formatNumber(n, lang);
  if (currency !== "RWF") return `${currency} ${amount}`;
  if (lang === "fr") return `${amount} FRW`;
  if (lang === "rw") return `Frw ${amount}`;
  return `RWF ${amount}`;
}

/** Replaces {name} placeholders. */
export function fill(text: string, vars?: Record<string, string | number | null | undefined>): string {
  if (!vars) return text;
  return Object.entries(vars).reduce((t, [k, v]) => t.split(`{${k}}`).join(v == null ? "" : String(v)), text);
}
