import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { CatalogFilters } from "@/components/catalog/CatalogFilters";
import { SortLinks } from "@/components/catalog/SortLinks";
import { ProductGrid } from "@/components/catalog/ProductGrid";
import {
  catalogQuery,
  parseCatalogParams,
  type CatalogSearchParams,
} from "@/lib/catalog";
import { getCatalogFilters } from "@/server/catalog/filters";
import { listProducts } from "@/server/catalog/products";

interface CatalogPageProps {
  searchParams: Promise<CatalogSearchParams>;
}

export async function generateMetadata({
  searchParams,
}: CatalogPageProps): Promise<Metadata> {
  const { title } = await getCatalogFilters(
    parseCatalogParams(await searchParams),
  );
  return {
    title: `${title} | TIMEZ`,
    description: `${title}. Каталог TIMEZ: товары, цены в гривнах и статусы наличия. Выбор по бренду и категории.`,
  };
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const params = await searchParams;
  const options = parseCatalogParams(params);
  const [products, filters] = await Promise.all([
    listProducts(options),
    getCatalogFilters(options),
  ]);
  return (
    <main className="bg-white pt-16 sm:pt-20">
      <PageHeader
        title={filters.title}
        breadcrumbs={[{ label: "Главная", href: "/" }, { label: "Каталог" }]}
        description="Выберите бренд и категорию, чтобы посмотреть товары каталога."
      />
      <div className="mx-auto max-w-page px-5 sm:px-10">
        <section
          aria-label="Фильтры и сортировка"
          className="flex flex-col gap-4 border-b border-noir/10 py-6 xl:flex-row xl:flex-wrap xl:items-start"
        >
          <div className="min-w-0 xl:flex-1 xl:basis-128">
            <CatalogFilters
              {...filters}
              brand={options.brand}
              category={options.category}
              query={catalogQuery(params)}
            />
          </div>
          <div className="flex w-auto min-w-0 max-w-full shrink-0 items-center justify-start gap-4 p-1 text-xs uppercase tracking-pill text-noir/70 max-xl:flex-wrap max-xl:self-start xl:justify-between">
            <p className="shrink-0 whitespace-nowrap" role="status">
              Показано: {products.length}
            </p>
            <SortLinks
              value={options.sort ?? "default"}
              query={catalogQuery(params)}
            />
          </div>
        </section>
        <section aria-label="Товары каталога" className="py-12 sm:py-16">
          <ProductGrid products={products} />
        </section>
      </div>
    </main>
  );
}
