import Link from "next/link";

export interface BreadcrumbsProps {
  items: readonly { label: string; href?: string }[];
  ariaLabel?: string;
}
export function Breadcrumbs({
  items,
  ariaLabel = "Хлебные крошки",
}: BreadcrumbsProps) {
  return (
    <nav aria-label={ariaLabel}>
      <ol className="flex flex-wrap items-center gap-2 text-eyebrow uppercase tracking-eyebrow text-gold">
        {items.map((item, index) => (
          <li
            key={`${item.href ?? "current"}-${index}`}
            className="flex items-center gap-2"
          >
            {index > 0 ? <span aria-hidden="true">/</span> : null}
            {item.href && index < items.length - 1 ? (
              <Link
                href={item.href}
                className="relative touch-target hover:underline"
              >
                {item.label}
              </Link>
            ) : (
              <span
                aria-current={index === items.length - 1 ? "page" : undefined}
              >
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
