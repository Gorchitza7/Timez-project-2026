import type { ComponentPropsWithRef, ReactNode } from "react";
import { Field, fieldDescription, fieldClasses } from "./Field";

export interface InputProps extends Omit<
  ComponentPropsWithRef<"input">,
  "children" | "id"
> {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
}
export function Input({
  id,
  label,
  error,
  hint,
  required,
  className = "",
  ...props
}: InputProps) {
  return (
    <Field id={id} label={label} error={error} hint={hint} required={required}>
      <input
        {...props}
        id={id}
        required={required}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={fieldDescription(
          id,
          hint,
          error,
          props["aria-describedby"],
        )}
        className={` ${fieldClasses} ${className}`}
      />
    </Field>
  );
}
