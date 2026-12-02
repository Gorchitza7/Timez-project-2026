import type { ComponentPropsWithRef, ReactNode } from "react";
import { Field, fieldDescription, fieldClasses } from "./Field";

export interface SelectProps extends Omit<
  ComponentPropsWithRef<"select">,
  "children" | "id"
> {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
  options: readonly { value: string; label: string; disabled?: boolean }[];
}
export function Select({
  id,
  label,
  error,
  hint,
  required,
  className = "",
  options,
  ...props
}: SelectProps) {
  return (
    <Field id={id} label={label} error={error} hint={hint} required={required}>
      <select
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
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
