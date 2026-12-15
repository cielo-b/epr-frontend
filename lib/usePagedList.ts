"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

/**
 * Loads one page of a list endpoint (?page=&pageSize=&q= plus filters) and keeps
 * search, filters and page in step: changing the search or a filter goes back to page 1.
 * Empty filter values are left out of the request.
 */
export function usePagedList<T>(
  path: string,
  {
    filters = {},
    pageSize: initialSize = 25,
    enabled = true,
  }: { filters?: Record<string, string | number | undefined | null>; pageSize?: number; enabled?: boolean } = {},
) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialSize);
  const [query, setQueryState] = useState("");
  const [debounced, setDebounced] = useState("");
  const [data, setData] = useState<Page<T>>({ items: [], total: 0, page: 1, pageSize: initialSize, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [version, setVersion] = useState(0);
  const filterKey = JSON.stringify(filters);
  const firstFilters = useRef(true);

  // Wait until typing pauses before searching.
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (firstFilters.current) {
      firstFilters.current = false;
      return;
    }
    setPage(1);
  }, [filterKey, debounced]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setLoading(true);
    const params: Record<string, string | number> = { page, pageSize };
    if (debounced) params.q = debounced;
    for (const [k, v] of Object.entries(JSON.parse(filterKey) as Record<string, unknown>)) {
      if (v !== undefined && v !== null && v !== "") params[k] = v as string | number;
    }
    api
      .get<Page<T>>(path, { params })
      .then((r) => {
        if (!alive) return;
        setData(r.data);
        setError(null);
        // A deletion can leave us past the last page.
        if (r.data.items.length === 0 && r.data.total > 0 && page > r.data.pages) setPage(r.data.pages);
      })
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [path, page, pageSize, debounced, filterKey, version, enabled]);

  const setQuery = useCallback((q: string) => setQueryState(q), []);
  const setPageSize = useCallback((s: number) => {
    setPageSizeState(s);
    setPage(1);
  }, []);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return {
    items: data.items,
    total: data.total,
    pages: data.pages,
    page,
    pageSize,
    setPage,
    setPageSize,
    query,
    setQuery,
    loading,
    error,
    reload,
    /** Props for <Pagination />. */
    pager: { page, pages: data.pages, total: data.total, pageSize, onPage: setPage, onPageSize: setPageSize },
  };
}

/** Reads a list endpoint that may answer with a Page or a plain array. */
export function itemsOf<T>(data: T[] | Page<T> | undefined | null): T[] {
  if (!data) return [];
  return Array.isArray(data) ? data : data.items;
}
