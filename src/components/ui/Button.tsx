import Link from "next/link";
import type { ComponentPropsWithRef, ReactNode } from "react";

const variants = {
  primary:
    "border-transparent bg-emerald text-white enabled:hover:bg-gold enabled:hover:text-noir data-[link=true]:hover:bg-gold data-[link=true]:hover:text-noir",
  inverse:
    "border-transparent bg-white text-noir shadow-cta enabled:hover:bg-gold data-[link=true]:hover:bg-gold",
  "outline-gold":
    "border-gold/60 text-gold enabled:hover:border-gold enabled:hover:bg-gold/10 data-[link=true]:hover:bg-gold/10 data-[link=true]:hover:border-gold",
  "outline-gold-solid":
    "border-gold text-gold enabled:hover:bg-gold enabled:hover:text-noir data-[link=true]:hover:bg-gold data-[link=true]:hover:text-noir",
  "outline-light":
    "border-noir/20 text-noir enabled:hover:border-noir enabled:hover:bg-noir enabled:hover:text-white data-[link=true]:hover:bg-noir data-[link=true]:hover:text-white data-[link=true]:hover:border-noir",
  dark: "border-transparent bg-noir text-white enabled:hover:bg-emerald data-[link=true]:hover:bg-emerald",
  "link-arrow": "border-transparent text-gold",
  destructive:
    "border-danger text-danger enabled:hover:bg-danger enabled:hover:text-white data-[link=true]:hover:bg-danger data-[link=true]:hover:text-white",
} as const;
const sizes = {
  s: "justify-center px-4 py-2 text-eyebrow tracking-label",
  m: "w-full justify-between px-6 py-3.5 text-xs tracking-action",
  l: "justify-center px-7 py-3.5 text-nav tracking-action",
} as const;
interface CommonProps {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  children: ReactNode;
  arrow?: boolean;
  className?: string;
}
type NativeButtonProps = CommonProps &
  ComponentPropsWithRef<"button"> & {
    href?: never;
    loading?: boolean;
    loadingLabel?: string;
  };
type LinkButtonProps = CommonProps &
  Omit<ComponentPropsWithRef<typeof Link>, "children" | "className"> & {
    disabled?: never;
    loading?: never;
    loadingLabel?: never;
  };
export type ButtonProps = NativeButtonProps | LinkButtonProps;

export function Button(props: ButtonProps) {
  const {
    variant = "primary",
    size = "m",
    children,
    arrow = false,
    className = "",
    loading,
    loadingLabel,
    disabled: isDisabled,
    ...nativeProps
  } = props;
  const disabled = isDisabled || loading;
  const inactive =
    disabled ||
    nativeProps["aria-disabled"] === true ||
    nativeProps["aria-disabled"] === "true";
  const classes = `group relative inline-flex items-center gap-3 rounded-sharp border font-medium uppercase transition-colors duration-300 touch-target ${sizes[size]} ${inactive ? "border-transparent bg-noir/10 text-noir/40" : variants[variant]} ${className}`;
  const content = (
    <>
      <span>{loading ? (loadingLabel ?? "Отправляем…") : children}</span>
      {arrow ? (
        <span
          aria-hidden="true"
          className={
            inactive
              ? undefined
              : "transition-transform duration-300 group-hover:translate-x-1.5 group-focus-visible:translate-x-1.5"
          }
        >
          →
        </span>
      ) : null}
    </>
  );
  if (nativeProps.href !== undefined) {
    return (
      <Link {...nativeProps} data-link="true" className={classes}>
        {content}
      </Link>
    );
  }
  return (
    <button
      {...nativeProps}
      type={nativeProps.type ?? "button"}
      disabled={disabled}
      aria-busy={loading || undefined}
      className={classes}
    >
      {content}
    </button>
  );
}
