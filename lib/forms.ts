import { t } from "@/lib/i18n";

/**
 * Prepares form state for the API: drops empty strings and nulls (the API rejects
 * "" for optional emails, ids and dates) and any keys listed in `omit`.
 */
export function clean<T extends Record<string, any>>(data: T, omit: string[] = []): Partial<T> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    if (omit.includes(k) || v === "" || v === null || v === undefined) continue;
    out[k] = v;
  }
  return out as Partial<T>;
}

/**
 * Readable message from an API error. The API already answers in the reader's language
 * (it receives Accept-Language), so its message is shown as is.
 */
export function apiError(error: any, fallback?: string): string {
  if (error && !error.response && (error.code === "ERR_NETWORK" || error.message === "Network Error")) {
    return t("common.networkError");
  }
  const msg = error?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(" · ");
  return msg || fallback || t("common.genericError");
}

/** Age in whole years on a given date (default today). */
export function ageOn(dateOfBirth: string, on = new Date()): number {
  const dob = new Date(dateOfBirth);
  let age = on.getFullYear() - dob.getFullYear();
  const m = on.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && on.getDate() < dob.getDate())) age--;
  return age;
}
