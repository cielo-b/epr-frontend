"use client";

import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { ChevronDown, Search } from "lucide-react";
import { cn } from "./cn";

interface FieldCtx {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}
const FieldContext = createContext<FieldCtx | null>(null);

/**
 * Label, control and help text as one unit. The control inside (Input, Select, Textarea)
 * gets its id, required flag and error state from here.
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  // Translated labels may end in " *": show the shared required marker instead.
  if (typeof label === "string" && /\s*\*$/.test(label)) {
    label = label.replace(/\s*\*$/, "");
    required = true;
  }
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <FieldContext.Provider value={{ id, describedBy: errorId ?? hintId, invalid: !!error, required }}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
          {required && <span className="ml-0.5 text-bad" aria-hidden>*</span>}
        </label>
        {children}
        {error ? (
          <p id={errorId} className="text-sm text-bad">{error}</p>
        ) : hint ? (
          <p id={hintId} className="text-sm text-ink-2">{hint}</p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}

const control =
  "w-full rounded-control border bg-surface text-base text-ink placeholder:text-ink-3 transition-colors focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-2";

export function useControl(props: { id?: string; required?: boolean; "aria-invalid"?: unknown }) {
  const f = useContext(FieldContext);
  const invalid = f?.invalid || props["aria-invalid"] === true;
  return {
    id: props.id ?? f?.id,
    required: props.required ?? f?.required,
    "aria-describedby": f?.describedBy,
    "aria-invalid": invalid || undefined,
    border: invalid ? "border-bad focus:border-bad" : "border-line hover:border-ink-3 focus:border-brand",
  };
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  const { border, ...a } = useControl(props);
  return <input ref={ref} {...props} {...a} className={cn(control, border, "h-10 px-3", className)} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 3, ...props },
  ref,
) {
  const { border, ...a } = useControl(props);
  return <textarea ref={ref} rows={rows} {...props} {...a} className={cn(control, border, "px-3 py-2 leading-relaxed", className)} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  const { border, ...a } = useControl(props);
  return (
    <div className={cn("relative", className)}>
      <select ref={ref} {...props} {...a} className={cn(control, border, "h-10 cursor-pointer appearance-none pl-3 pr-9")}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" aria-hidden />
    </div>
  );
});

export function Checkbox({
  label,
  description,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode; description?: ReactNode }) {
  const id = useId();
  return (
    <label htmlFor={props.id ?? id} className={cn("flex cursor-pointer items-start gap-3", className)}>
      <input
        id={props.id ?? id}
        type="checkbox"
        {...props}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line accent-brand"
      />
      <span className="flex flex-col gap-0.5">
        <span className="text-base text-ink">{label}</span>
        {description && <span className="text-sm text-ink-2">{description}</span>}
      </span>
    </label>
  );
}

/** Search box for list pages. */
export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Read by screen readers; defaults to the placeholder. */
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className={cn(control, "h-10 border-line pl-9 pr-3 hover:border-ink-3 focus:border-brand")}
      />
    </div>
  );
}

/** Two or three fields side by side on wide screens, stacked on phones. */
export function FieldRow({ children, cols = 2, className }: { children: ReactNode; cols?: 2 | 3; className?: string }) {
  return <div className={cn("grid grid-cols-1 gap-4", cols === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2", className)}>{children}</div>;
}

/** A titled group of fields inside a form. */
export function FieldGroup({ title, description, children }: { title: ReactNode; description?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 border-t border-line-soft pt-5 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden className="-mb-1">
        <p className="text-md font-semibold text-ink">{title}</p>
        {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}
