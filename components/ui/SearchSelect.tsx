"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { t } from "@/lib/i18n";
import { cn } from "./cn";
import { useControl } from "./Field";

export type SelectOption = { value: string; label: string; detail?: string };

/**
 * A select whose options can be searched by typing. Use it for lists that can be
 * long (parishes, communities, ministers); short fixed lists keep the plain Select.
 * `emptyLabel` is the first choice, for "none" or "all".
 */
export function SearchSelect({
  value,
  onChange,
  options,
  emptyLabel,
  placeholder,
  disabled,
  required,
  id,
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  emptyLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const listId = useId();
  const field = useControl({ id, required });
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const all: SelectOption[] = useMemo(
    () => (emptyLabel !== undefined ? [{ value: "", label: emptyLabel }, ...options] : options),
    [options, emptyLabel],
  );
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return all;
    return all.filter((o) => o.value && words.every((w) => `${o.label} ${o.detail ?? ""}`.toLowerCase().includes(w)));
  }, [all, query]);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(Math.max(0, all.findIndex((o) => o.value === value)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const choose = (o: SelectOption) => {
    onChange(o.value);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setOpen(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open && shown[active]) {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={box} className={cn("relative", className)}>
      <input
        ref={input}
        id={field.id}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-describedby={field["aria-describedby"]}
        aria-invalid={field["aria-invalid"]}
        autoComplete="off"
        disabled={disabled}
        required={!!field.required && !value}
        readOnly={!open}
        value={open ? query : selected?.label ?? (value ? "" : emptyLabel ?? "")}
        placeholder={open ? t("picker.typeToSearch") : placeholder}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        className={cn(
          "h-10 w-full cursor-pointer rounded-control border bg-surface pl-3 pr-9 text-base text-ink placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-2",
          field.border,
          !selected && !open && "text-ink-2",
        )}
      />
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
      {open && !disabled && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full min-w-48 overflow-y-auto rounded-control border border-line bg-surface py-1 shadow-pop">
          {!shown.length ? (
            <li className="px-3 py-2 text-sm text-ink-2">{t("common.noResults")}</li>
          ) : (
            shown.map((o, i) => (
              <li
                key={o.value || "_empty"}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                onMouseEnter={() => setActive(i)}
                className={cn("flex cursor-pointer items-start gap-2 px-3 py-2", i === active && "bg-brand-tint")}
              >
                <Check className={cn("mt-0.5 h-4 w-4 shrink-0 text-brand", o.value !== value && "invisible")} aria-hidden />
                <span className="min-w-0">
                  <span className={cn("block text-base", o.value ? "text-ink" : "text-ink-2")}>{o.label}</span>
                  {o.detail && <span className="block text-sm text-ink-2">{o.detail}</span>}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
