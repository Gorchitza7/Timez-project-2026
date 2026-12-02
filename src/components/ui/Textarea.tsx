import type { ComponentPropsWithRef, ReactNode } from "react";
import { Field, fieldDescription, fieldClasses } from "./Field";

export interface TextareaProps extends Omit<
  ComponentPropsWithRef<"textarea">,
  "children" | "id"
> {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
}
export function Textarea({
  id,
  label,
  error,
  hint,
  required,
  className = "",
  ...props
}: TextareaProps) {
  return (
    <Field id={id} label={label} error={error} hint={hint} required={required}>
      <textarea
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
