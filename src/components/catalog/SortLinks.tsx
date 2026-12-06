import Link from "next/link";
import type { CatalogSort } from "@/lib/catalog";

export interface SortLinksProps {
  value: CatalogSort;
  query: string;
}

const options = [
  { value: "default", label: "По умолчанию" },
  { value: "price_asc", label: "Сначала дешевле" },
  { value: "price_desc", label: "Сначала дороже" },
] as const;

export function SortLinks({ value, query }: SortLinksProps) {
  return (
    <nav aria-label="Сортировка" className="flex shrink-0 items-center gap-4">
      <span>Сортировка:</span>
      {options.map((option) => {
        const params = new URLSearchParams(query);
        params.set("sort", option.value);
        const active = value === option.value;
        return (
          <Link
            key={option.value}
            href={`/catalog?${params.toString()}`}
            aria-current={active ? "true" : undefined}
            className={`inline-flex min-h-11 items-center whitespace-nowrap transition-colors ${active ? "text-emerald" : "text-noir/70 hover:text-gold"}`}
          >
            <span
              className={`border-b py-1 ${active ? "border-gold" : "border-transparent"}`}
            >
              {option.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
