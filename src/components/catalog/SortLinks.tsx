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
    <nav
      aria-label="Сортировка"
      className="flex min-w-0 items-center justify-end gap-3"
    >
      <span className="shrink-0 text-noir/70">Сортировка</span>
      <div className="min-w-0 overflow-x-auto p-1">
        <div className="flex w-max border border-noir/20">
          {options.map((option) => {
            const params = new URLSearchParams(query);
            params.delete("page");
            params.set("sort", option.value);
            const active = value === option.value;
            return (
              <Link
                key={option.value}
                href={`/catalog?${params.toString()}`}
                aria-current={active ? "true" : undefined}
                className={`relative inline-flex min-h-9 shrink-0 items-center whitespace-nowrap border-r border-noir/20 px-3 py-2 text-xs transition-colors last:border-r-0 focus-visible:z-10 ${active ? "bg-emerald text-white" : "bg-white text-noir/70 hover:z-10 hover:text-emerald hover:outline hover:outline-1 hover:outline-gold"}`}
              >
                {option.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
