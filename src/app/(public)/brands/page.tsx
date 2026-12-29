import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BrandCard } from "@/components/catalog/BrandCard";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  brandPresentation,
  orderBrands,
} from "@/components/catalog/brand-presentation";
import { Badge } from "@/components/ui/Badge";
import { formatModelCount } from "@/lib/format";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import { getAvailableCategoryCount } from "@/server/catalog/products";
import { metadataDescription } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const brands = await getBrandsWithCounts();
  return {
    title: "Бренды",
    description: metadataDescription(
      `Бренды в каталоге TIMEZ${brands.length ? `: ${brands.map((brand) => brand.name).join(", ")}` : ""}. Коллекции и количество доступных моделей.`,
    ),
    alternates: { canonical: "/brands" },
  };
}

// Временные тексты и фото Pixso согласованы для пункта 7; заменить перед публикацией (пункт 25).
const content = {
  title: "Бренды",
  description:
    "Выберите часовой дом или категорию аксессуаров, чтобы просмотреть модели в наличии.",
  accessories: {
    title: "Аксессуары",
    eyebrow: "Ремешки и дорожные футляры",
    description:
      "Быстросъёмные кожаные и каучуковые ремешки, роллы для хранения часов.",
    action: "Смотреть коллекцию",
    imageSrc: "/images/temp/brands/accessories.png",
    imageAlt: "Браслет для часов",
  },
};

export default async function BrandsPage() {
  const [brands, accessoriesCount] = await Promise.all([
    getBrandsWithCounts(),
    getAvailableCategoryCount("accessories"),
  ]);
  const orderedBrands = orderBrands(brands);
  const accessories = content.accessories;
  return (
    <main className="pt-16 sm:pt-20">
      <PageHeader
        title={content.title}
        count={brands.length}
        description={content.description}
        breadcrumbs={[
          { label: "Главная", href: "/" },
          { label: content.title },
        ]}
      />
      <div className="mx-auto max-w-page space-y-6 px-5 py-20 sm:space-y-8 sm:px-10">
        <div className="grid grid-cols-1 gap-6 sm:gap-8 md:grid-cols-2">
          {orderedBrands.map((brand, index) => {
            const presentation = brandPresentation.find(
              (item) => item.slug === brand.slug,
            );
            const variants = [1, 2, 3, 4] as const;
            return (
              <BrandCard
                imageLoading={index === 0 ? "eager" : "lazy"}
                key={brand.slug}
                {...presentation}
                href={`/catalog?brand=${encodeURIComponent(brand.slug)}`}
                name={brand.name}
                availableModelCount={brand.availableProductCount}
                gradientVariant={variants[index % variants.length]}
              />
            );
          })}
        </div>
        <Link
          href="/catalog?category=accessories"
          className="group relative flex min-h-95 flex-col justify-between overflow-hidden border border-gold/25 bg-linear-to-r from-noir via-emerald-shade to-emerald text-white sm:min-h-brand"
        >
          <div className="pointer-events-none absolute inset-0">
            <Image
              src={accessories.imageSrc}
              alt={accessories.imageAlt}
              width={1570}
              height={1840}
              sizes="(min-width: 1480px) 840px, (min-width: 1024px) calc(60vw - 48px), (min-width: 768px) calc(75vw - 60px), 615px"
              className="absolute top-3/5 left-1/4 h-180 w-auto max-w-none -translate-y-1/2 object-contain transition-transform duration-700 ease-boutique group-hover:scale-104 group-focus-visible:scale-104 md:left-1/3 md:h-auto md:w-3/4 lg:w-3/5"
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-linear-to-r from-noir via-noir/90 via-60% to-noir/20 lg:hidden"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -bottom-32 size-90 rounded-full border border-gold/15"
          />
          <div className="relative flex items-start justify-between gap-4 p-8 sm:p-12">
            <p className="max-w-40 text-micro tracking-pill text-white/80 uppercase sm:max-w-none">
              {accessories.eyebrow}
            </p>
            <Badge variant="model-count" className="shrink-0 text-gold-light!">
              {accessoriesCount === 0
                ? "Моделей пока нет"
                : `${formatModelCount(accessoriesCount)} в наличии`}
            </Badge>
          </div>
          <div className="relative mt-40 flex flex-col gap-6 border-t border-white/15 p-8 sm:p-12 md:flex-row md:items-end md:justify-between">
            <div className="max-w-64 lg:w-1/3 lg:max-w-sm">
              <h2 className="font-serif text-3xl font-normal tracking-label uppercase xl:text-h3">
                {accessories.title}
              </h2>
              <p className="mt-2 text-xs text-white/80">
                {accessories.description}
              </p>
            </div>
            <span className="inline-flex shrink-0 self-end items-center gap-3 text-eyebrow tracking-action text-gold-light uppercase">
              {accessories.action}{" "}
              <span
                aria-hidden="true"
                className="transition-transform duration-300 group-hover:translate-x-1.5 group-focus-visible:translate-x-1.5"
              >
                →
              </span>
            </span>
          </div>
        </Link>
      </div>
    </main>
  );
}
