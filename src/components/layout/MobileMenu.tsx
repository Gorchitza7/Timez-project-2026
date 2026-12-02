import Link from "next/link";
import type { Brand, Category } from "@/lib/validation/product";

export interface MenuLinksProps {
  brands: readonly Brand[];
  categories: readonly Category[];
}

export function CatalogLinks({ brands, categories }: MenuLinksProps) {
  return (
    <>
      {brands.map((brand) => (
        <Link
          key={brand.slug}
          href={`/catalog?brand=${brand.slug}`}
          className="hover:text-gold"
        >
          {brand.name}
        </Link>
      ))}
      {categories.map((category) => (
        <Link
          key={category.slug}
          href={`/catalog?category=${category.slug}`}
          className="hover:text-gold"
        >
          {category.name}
        </Link>
      ))}
    </>
  );
}

export function MobileMenu({ brands, categories }: MenuLinksProps) {
  return (
    <div className="space-y-5 py-5 md:hidden">
      <div>
        <h2 className="mb-3 text-xs text-gold">Бренды</h2>
        <div className="flex flex-wrap gap-x-5 gap-y-4 text-eyebrow tracking-action text-white/60 uppercase">
          <CatalogLinks brands={brands} categories={[]} />
        </div>
      </div>
      <div>
        <h2 className="mb-3 text-xs text-gold">Категории</h2>
        <div className="flex flex-wrap gap-x-5 gap-y-4 text-eyebrow tracking-action text-white/60 uppercase">
          <CatalogLinks brands={[]} categories={categories} />
        </div>
      </div>
    </div>
  );
}
