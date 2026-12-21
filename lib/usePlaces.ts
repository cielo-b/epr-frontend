"use client";

import { useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import { cachedGet } from "@/lib/offline";
import { itemsOf } from "@/lib/usePagedList";
import type { SelectOption } from "@/components/ui/SearchSelect";

export type Presbytery = { id: string; name: string };
export type ParishRow = { id: string; name: string; code?: string; presbyteryId: string; presbytery?: { name: string } };
export type CommunityRow = { id: string; name: string; code?: string; parishId: string };

/**
 * The church structure for pickers: presbyteries, and the parishes of the chosen
 * presbytery (all parishes the user can see when none is chosen).
 * Each list holds only what the signed-in user is allowed to see.
 */
export function usePlaces(enabled: boolean) {
  const [presbyteries, setPresbyteries] = useState<Presbytery[]>([]);
  const [parishes, setParishes] = useState<ParishRow[]>([]);

  useEffect(() => {
    if (!enabled) return;
    cachedGet<Presbytery[]>("/presbyteries").then((d) => setPresbyteries(itemsOf<Presbytery>(d))).catch(() => setPresbyteries([]));
    cachedGet<ParishRow[]>("/parishes").then((d) => setParishes(itemsOf<ParishRow>(d))).catch(() => setParishes([]));
  }, [enabled]);

  return useMemo(
    () => ({
      presbyteries,
      parishes,
      presbyteryOptions: presbyteries.map((p): SelectOption => ({ value: p.id, label: p.name })),
      /** Parishes of one presbytery, or all of them. */
      parishOptions: (presbyteryId?: string): SelectOption[] =>
        parishes
          .filter((p) => !presbyteryId || p.presbyteryId === presbyteryId)
          .map((p) => ({ value: p.id, label: p.name, detail: presbyteryId ? p.code : p.presbytery?.name })),
      presbyteryOf: (parishId?: string) => parishes.find((p) => p.id === parishId)?.presbyteryId ?? "",
      /** Whether the user sees more than one presbytery (else the presbytery picker is left out). */
      manyPresbyteries: presbyteries.length > 1,
      manyParishes: parishes.length > 1,
    }),
    [presbyteries, parishes],
  );
}

/** Communities of one parish; empty until a parish is chosen. */
export function useCommunities(parishId?: string) {
  const [rows, setRows] = useState<CommunityRow[]>([]);
  useEffect(() => {
    if (!parishId) return setRows([]);
    let live = true;
    cachedGet<CommunityRow[]>("/communities", { parishId })
      .then((d) => live && setRows(itemsOf<CommunityRow>(d)))
      .catch(() => live && setRows([]));
    return () => {
      live = false;
    };
  }, [parishId]);
  return useMemo(() => rows.map((c): SelectOption => ({ value: c.id, label: c.name, detail: c.code })), [rows]);
}

export type LocalChurchRow = { id: string; name: string; code: string; parishId: string };

/** Local churches (chapels) of one parish; empty until a parish is chosen. */
export function useLocalChurches(parishId?: string) {
  const [rows, setRows] = useState<LocalChurchRow[]>([]);
  useEffect(() => {
    if (!parishId) {
      setRows([]);
      return;
    }
    let alive = true;
    api
      .get("/local-churches", { params: { parishId } })
      .then((r) => alive && setRows(itemsOf<LocalChurchRow>(r.data)))
      .catch(() => alive && setRows([]));
    return () => {
      alive = false;
    };
  }, [parishId]);
  return rows;
}
