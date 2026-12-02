import type { ComponentPropsWithRef, ReactNode } from "react";
import { Field, fieldDescription } from "./Field";

export interface CheckboxProps extends Omit<
  ComponentPropsWithRef<"input">,
  "children" | "id" | "type"
> {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
}
export function Checkbox({
  id,
  label,
  error,
  hint,
  required,
  className = "",
  ...props
}: CheckboxProps) {
  return (
    <Field
      id={id}
      label={label}
      error={error}
      hint={hint}
      required={required}
      inline
    >
      <input
        {...props}
        type="checkbox"
        id={id}
        required={required}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={fieldDescription(
          id,
          hint,
          error,
          props["aria-describedby"],
        )}
        className={` size-4 shrink-0 accent-emerald focus-visible:outline-gold ${className}`}
      />
    </Field>
  );
}
