"use client";

import { useId, type ReactNode, type TdHTMLAttributes, type ThHTMLAttributes } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { t, fmtNum } from "@/lib/i18n";
import { cn } from "./cn";
import { IconButton } from "./Button";
import { Spinner } from "./Spinner";

/**
 * A register-style table: header row, hairline rows, numbers aligned right.
 * Wide tables scroll sideways inside their panel instead of breaking the page.
 */
export function Table({
  children,
  className,
  label,
  phoneHide,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
  /**
   * Column numbers (from 1) a phone does without, below 640px. Repeat what matters from them
   * in the row's first cell with <PhoneOnly>. Keep the name and the actions column.
   */
  phoneHide?: number[];
}) {
  const id = useId();
  const rule = phoneHide?.length
    ? `@media screen and (max-width:639px){${phoneHide.map((n) => `[data-table="${id}"]>*>tr>:nth-child(${n})`).join(",")}{display:none}}`
    : null;
  return (
    <div className="scrollbar-thin overflow-x-auto">
      {rule && <style>{rule}</style>}
      <table aria-label={label} data-table={id} className={cn("w-full border-collapse text-left text-base", className)}>
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="border-b border-line bg-paper/60">
      <tr>{children}</tr>
    </thead>
  );
}

export function Th({ children, className, align, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { align?: "right" | "center" }) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap px-3 py-2.5 text-sm font-medium text-ink-2 first:pl-4 last:pr-4 sm:px-4 sm:first:pl-5 sm:last:pr-5",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
      {...rest}
    >
      {children}
    </th>
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-line-soft">{children}</tbody>;
}

export function Tr({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <tr
      onClick={onClick}
      className={cn("transition-colors hover:bg-paper/70", onClick && "cursor-pointer", className)}
    >
      {children}
    </tr>
  );
}

export function Td({ children, className, align, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { align?: "right" | "center" }) {
  return (
    <td
      className={cn("px-3 py-3 align-middle text-ink first:pl-4 last:pr-4 sm:px-4 sm:first:pl-5 sm:last:pr-5", align === "right" && "figures whitespace-nowrap text-right", align === "center" && "text-center", className)}
      {...rest}
    >
      {children}
    </td>
  );
}

/** A line under the row's main cell, shown only on phones, carrying what the hidden columns say. */
export function PhoneOnly({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2 sm:hidden", className)}>{children}</div>;
}

/** Loading and empty rows that span the whole table. */
export function TableState({ colSpan, loading, empty }: { colSpan: number; loading?: boolean; empty?: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-5 py-14 text-center text-ink-2">
        {loading ? (
          <span role="status" className="inline-flex items-center gap-3">
            <Spinner className="text-brand" />
            {t("common.loading")}
          </span>
        ) : (
          empty
        )}
      </td>
    </tr>
  );
}

/** "21–40 of 136" with previous / next and a page-size choice. */
export function Pagination({
  page,
  pages,
  total,
  pageSize,
  onPage,
  onPageSize,
  sizes = [10, 25, 50, 100],
  className,
}: {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize?: (size: number) => void;
  sizes?: number[];
  className?: string;
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav
      aria-label={t("pager.label")}
      className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-5 py-3 text-sm text-ink-2", className)}
    >
      <p className="figures">{t("pager.range", { from: fmtNum(from), to: fmtNum(to), total: fmtNum(total) })}</p>
      <div className="flex items-center gap-4">
        {onPageSize && (
          <label className="flex items-center gap-2">
            <span>{t("pager.perPage")}</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSize(Number(e.target.value))}
              className="h-8 cursor-pointer rounded-control border border-line bg-surface px-2 text-sm text-ink focus:border-brand focus:outline-none"
            >
              {sizes.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <div className="flex items-center gap-1">
          <IconButton label={t("pager.previous")} size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <span className="figures min-w-[4.5rem] text-center">{t("pager.page", { page: fmtNum(page), pages: fmtNum(pages) })}</span>
          <IconButton label={t("pager.next")} size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
    </nav>
  );
}
