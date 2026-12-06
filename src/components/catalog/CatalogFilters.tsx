import Link from "next/link";
import { catalogFilterHref, type CatalogFilterOption } from "@/lib/catalog";

export interface CatalogFiltersProps {
  brands: readonly CatalogFilterOption[];
  categories: readonly CatalogFilterOption[];
  allBrandsCount: number;
  allCategoriesCount: number;
  brand?: string;
  category?: string;
  query: string;
}

export function CatalogFilters({
  brands,
  categories,
  allBrandsCount,
  allCategoriesCount,
  brand,
  category,
  query,
}: CatalogFiltersProps) {
  const rows = [
    {
      key: "brand",
      label: "Бренды",
      options: brands,
      selected: brand,
      count: allBrandsCount,
    },
    {
      key: "category",
      label: "Категории",
      options: categories,
      selected: category,
      count: allCategoriesCount,
    },
  ] as const;
  return (
    <div className="min-w-0 space-y-4">
      {rows.map((row) => (
        <nav
          key={row.key}
          aria-label={row.label}
          className="flex gap-2 overflow-x-auto p-1 md:flex-wrap md:overflow-visible"
        >
          {[
            { slug: undefined, name: "Все", count: row.count },
            ...row.options,
          ].map((option) => {
            const active = row.selected === option.slug;
            const disabled = option.slug !== undefined && option.count === 0;
            const classes = `inline-flex min-h-11 shrink-0 items-center border px-4 py-2 text-xs uppercase tracking-pill ${disabled ? "cursor-not-allowed border-noir/10 bg-surface text-noir/70" : active ? "border-emerald bg-emerald text-white" : "border-noir/15 bg-white text-noir transition-colors hover:border-gold"}`;
            const label = `${option.name} (${option.count})`;
            return disabled ? (
              <span key={option.slug} aria-disabled="true" className={classes}>
                {label}
              </span>
            ) : (
              <Link
                key={option.slug ?? "all"}
                href={catalogFilterHref(query, row.key, option.slug)}
                aria-current={active ? "true" : undefined}
                className={classes}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      ))}
    </div>
  );
}
