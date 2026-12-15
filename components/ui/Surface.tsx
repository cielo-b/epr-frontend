import type { ReactNode } from "react";
import { cn } from "./cn";

/** The one container: white, bordered, no shadow. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  flush,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** No inner padding (tables, lists). */
  flush?: boolean;
}) {
  return (
    <section className={cn("rounded-panel border border-line bg-surface", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="text-md font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn(!flush && "p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Search, filters and actions above a table, inside its panel. */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 border-b border-line-soft px-5 py-4 md:flex-row md:flex-wrap md:items-center", className)}>
      {children}
    </div>
  );
}

/**
 * Key figures in one strip, separated by rules, like the totals line of a register.
 * Each figure can link to its page.
 */
export function Figures({
  items,
  className,
}: {
  items: { label: ReactNode; value: ReactNode; note?: ReactNode; tone?: "default" | "warn" | "bad" }[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 overflow-hidden rounded-panel border border-line bg-surface sm:grid-cols-3",
        items.length >= 4 && "lg:grid-cols-4",
        items.length >= 5 && "xl:grid-cols-5",
        className,
      )}
    >
      {items.map((it, i) => (
        <div key={i} className="-ml-px -mt-px border-l border-t border-line-soft px-5 py-4">
          <dt className="text-sm text-ink-2">{it.label}</dt>
          <dd
            className={cn(
              "figures mt-1 font-serif text-xl font-semibold",
              it.tone === "warn" ? "text-warn" : it.tone === "bad" ? "text-bad" : "text-ink",
            )}
          >
            {it.value}
          </dd>
          {it.note && <dd className="mt-0.5 text-sm text-ink-2">{it.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Label / value pairs for detail views. */
export function DetailList({ items, cols = 2 }: { items: { label: ReactNode; value: ReactNode }[]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-4", cols >= 2 && "sm:grid-cols-2", cols === 3 && "lg:grid-cols-3")}>
      {items.map((it, i) => (
        <div key={i} className="min-w-0">
          <dt className="text-sm text-ink-2">{it.label}</dt>
          <dd className="mt-0.5 break-words text-base text-ink">{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What to show when a list has nothing in it: say so, and offer the next step. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      {icon && <div className="mb-3 text-ink-3 [&>svg]:h-8 [&>svg]:w-8">{icon}</div>}
      <p className="text-md font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-base text-ink-2">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
