import type { ReactNode } from "react";

export interface FieldProps {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  inline?: boolean;
}
export function fieldDescription(
  id: string,
  hint?: string,
  error?: string,
  describedBy?: string,
): string | undefined {
  return (
    [
      describedBy,
      hint ? `${id}-hint` : undefined,
      error ? `${id}-error` : undefined,
    ]
      .filter(Boolean)
      .join(" ") || undefined
  );
}
export const fieldClasses =
  "w-full rounded-none border border-noir/20 bg-white px-3 py-2.5 text-sm text-noir placeholder:text-noir/40 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold disabled:bg-fog disabled:text-noir/40 aria-invalid:border-danger";
export function Field({
  id,
  label,
  error,
  hint,
  required,
  children,
  inline = false,
}: FieldProps) {
  const labelElement = (
    <label
      htmlFor={id}
      className={`${inline ? "relative touch-target" : ""} text-eyebrow uppercase tracking-pill text-noir/60`}
    >
      {label}
      {required ? <span aria-hidden="true"> *</span> : null}
    </label>
  );
  return (
    <div className="grid gap-2">
      {inline ? (
        <div className="flex min-h-11 items-center gap-3">
          {children}
          {labelElement}
        </div>
      ) : (
        <>
          {labelElement}
          {children}
        </>
      )}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-noir/60">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
