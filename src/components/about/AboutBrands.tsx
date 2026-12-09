import { BrandCard } from "@/components/catalog/BrandCard";
import {
  brandPresentation,
  orderBrands,
} from "@/components/catalog/brand-presentation";
import type { BrandWithCount } from "@/lib/validation/product";

export function AboutBrands({ brands }: { brands: readonly BrandWithCount[] }) {
  const visibleBrands = orderBrands(
    brands.filter((brand) => brand.slug !== "timez"),
  );
  if (!visibleBrands.length) return null;
  return (
    <section
      aria-labelledby="about-brands-title"
      className="mx-auto max-w-page px-5 pb-16 sm:px-10 sm:pb-20"
    >
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="mb-3 text-xs font-medium tracking-eyebrow text-emerald uppercase">
            Бренды в каталоге
          </p>
          <h2
            id="about-brands-title"
            className="font-serif text-3xl sm:text-4xl"
          >
            Ключевые часовые дома
          </h2>
        </div>
        <p className="text-sm text-noir/70">
          Выберите бренд, чтобы перейти в каталог
        </p>
      </div>
      <div className="grid grid-cols-1 gap-6 sm:gap-8 md:grid-cols-2 xl:grid-cols-4">
        {visibleBrands.map((brand, index) => {
          const presentation = brandPresentation.find(
            (item) => item.slug === brand.slug,
          );
          const variants = [1, 2, 3, 4] as const;
          return (
            <BrandCard
              key={brand.slug}
              compact
              href={`/catalog?brand=${encodeURIComponent(brand.slug)}`}
              name={brand.name}
              eyebrow={presentation?.eyebrow}
              imageSrc={presentation?.imageSrc ?? brand.imagePath}
              imageAlt={presentation?.imageAlt ?? brand.name}
              gradientVariant={
                presentation?.gradientVariant ??
                variants[index % variants.length]
              }
              availableModelCount={brand.availableProductCount}
            />
          );
        })}
      </div>
    </section>
  );
}
