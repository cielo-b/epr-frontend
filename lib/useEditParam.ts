"use client";

import { useEffect } from "react";
import api from "@/lib/api";

/**
 * Opens the edit form when the page is reached with ?edit=<id>
 * (the "Edit" button of a detail page), then clears it from the address.
 */
export function useEditParam<T>(path: string, enabled: boolean, open: (row: T) => void) {
  useEffect(() => {
    if (!enabled) return;
    const id = new URLSearchParams(window.location.search).get("edit");
    if (!id) return;
    window.history.replaceState({}, "", window.location.pathname);
    api.get(`${path}/${id}`).then((res) => open(res.data)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, path]);
}
