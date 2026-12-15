"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import api from "@/lib/api";
import { t } from "@/lib/i18n";
import { itemsOf } from "@/lib/usePagedList";
import { cn } from "./cn";
import { Spinner } from "./Spinner";
import { useControl } from "./Field";

/**
 * Pick one record from a long register by typing part of its name.
 * Searches the server (?q=), so it works however many records there are.
 */
export function RecordPicker<T extends { id: string }>({
  path,
  value,
  selectedLabel,
  onChange,
  label,
  detail,
  filters,
  placeholder,
  required,
  disabled,
  id,
}: {
  /** API list path, e.g. "/members". */
  path: string;
  value: string;
  /** Text shown for the current value (when editing a saved record). */
  selectedLabel?: string;
  onChange: (id: string, row: T | null) => void;
  label: (row: T) => string;
  detail?: (row: T) => string | undefined;
  filters?: Record<string, string | undefined>;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
}) {
  const listId = useId();
  const field = useControl({ id, required });
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(selectedLabel ?? "");
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => setText(selectedLabel ?? ""), [selectedLabel]);
  const key = JSON.stringify(filters ?? {});

  // Search as the person types (debounced).
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      setLoading(true);
      const params: Record<string, string> = { page: "1", pageSize: "8" };
      for (const [k, v] of Object.entries(filters ?? {})) if (v) params[k] = v;
      if (text.trim() && !value) params.q = text.trim();
      api
        .get(path, { params })
        .then((r) => {
          setRows(itemsOf<T>(r.data));
          setActive(0);
        })
        .catch(() => setRows([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, open, path, key]);

  // Close when clicking elsewhere.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const choose = (row: T) => {
    onChange(row.id, row);
    setText(label(row));
    setOpen(false);
  };

  const clear = () => {
    onChange("", null);
    setText("");
    setOpen(true);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open && rows[active]) {
      e.preventDefault();
      choose(rows[active]);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={box} className="relative">
      <input
        id={field.id}
        aria-describedby={field["aria-describedby"]}
        aria-invalid={field["aria-invalid"]}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        required={!!field.required && !value}
        value={text}
        placeholder={placeholder ?? t("picker.typeToSearch")}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        onChange={(e) => {
          setText(e.target.value);
          if (value) onChange("", null);
          setOpen(true);
        }}
        className="h-10 w-full rounded-control border border-line bg-surface pl-3 pr-16 text-base text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-paper aria-[invalid=true]:border-bad"
      />
      <div className="absolute inset-y-0 right-2 flex items-center gap-1 text-ink-3">
        {loading && <Spinner className="h-4 w-4" />}
        {value && !disabled ? (
          <button type="button" onClick={clear} aria-label={t("picker.clear")} className="rounded p-0.5 hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        ) : (
          <ChevronDown className="h-4 w-4" aria-hidden />
        )}
      </div>
      {open && !disabled && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-control border border-line bg-surface py-1 shadow-pop"
        >
          {!rows.length && !loading ? (
            <li className="px-3 py-2 text-sm text-ink-2">{t("common.noResults")}</li>
          ) : (
            rows.map((row, i) => (
              <li
                key={row.id}
                role="option"
                aria-selected={row.id === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(row);
                }}
                onMouseEnter={() => setActive(i)}
                className={cn("cursor-pointer px-3 py-2", i === active && "bg-brand-tint")}
              >
                <div className="text-base text-ink">{label(row)}</div>
                {detail?.(row) && <div className="text-sm text-ink-2">{detail(row)}</div>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
