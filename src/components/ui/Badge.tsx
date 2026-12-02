import type { ComponentPropsWithoutRef } from "react";

const variants = {
  in_stock: "border-transparent text-emerald",
  on_order: "border-gold/50 bg-gold/20 text-noir",
  out_of_stock: "border-noir/20 bg-fog text-noir/60",
  new: "border-transparent bg-gold text-noir",
  processing: "border-transparent bg-forest text-white",
  confirmed: "border-transparent bg-emerald text-white",
  completed: "border-transparent bg-noir text-white",
  cancelled: "border-noir/30 text-noir/60",
  "model-count":
    "border-gold/40 bg-noir/75 px-3.5 py-1.5 text-xs text-gold backdrop-blur-sm",
} as const;
export interface BadgeProps extends ComponentPropsWithoutRef<"span"> {
  variant: keyof typeof variants;
}
export function Badge({
  variant,
  children,
  className = "",
  ...props
}: BadgeProps) {
  return (
    <span
      {...props}
      className={`inline-flex items-center gap-1.5 rounded-sharp border font-normal ${variant === "model-count" ? "" : "px-2 py-1 text-micro uppercase tracking-pill"} ${variants[variant]} ${className}`}
    >
      {variant === "in_stock" ? (
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-emerald"
        />
      ) : null}
      {children}
    </span>
  );
}
