import Link from "next/link";
import { catalogPageHref, catalogPageNumbers } from "@/lib/catalog";
import { CATALOG_PAGE_SIZE } from "@/lib/constants";

export interface PaginationProps {
  page: number;
  total: number;
  query: string;
}

export function Pagination({ page, total, query }: PaginationProps) {
  const totalPages = Math.ceil(total / CATALOG_PAGE_SIZE);
  if (totalPages <= 1) return null;
  const classes =
    "inline-flex min-h-11 min-w-11 items-center justify-center border px-3 py-2 text-xs uppercase tracking-pill";
  const inactive = `${classes} border-noir/15 bg-white text-noir transition-colors hover:border-gold hover:text-emerald`;
  const disabled = `${classes} border-noir/10 bg-surface text-noir/70`;
  return (
    <nav
      aria-label="Страницы каталога"
      className="mt-10 flex flex-wrap items-center justify-center gap-2"
    >
      {page > 1 ? (
        <Link href={catalogPageHref(query, page - 1)} className={inactive}>
          Назад
        </Link>
      ) : (
        <span aria-disabled="true" className={disabled}>
          Назад
        </span>
      )}
      {catalogPageNumbers(page, totalPages).map((value, index) =>
        value === "ellipsis" ? (
          <span
            key={`ellipsis-${index}`}
            aria-hidden="true"
            className="px-1 text-noir/70"
          >
            …
          </span>
        ) : (
          <Link
            key={value}
            href={catalogPageHref(query, value)}
            aria-label={`Страница ${value}`}
            aria-current={value === page ? "page" : undefined}
            className={
              value === page
                ? `${classes} border-emerald bg-emerald text-white`
                : inactive
            }
          >
            {value}
          </Link>
        ),
      )}
      {page < totalPages ? (
        <Link href={catalogPageHref(query, page + 1)} className={inactive}>
          Вперёд
        </Link>
      ) : (
        <span aria-disabled="true" className={disabled}>
          Вперёд
        </span>
      )}
    </nav>
  );
}
