import "server-only";
import brandsData from "../../../prisma/data/brands.json";
import {
  brandSchema,
  type ListProductsOptions,
} from "@/lib/validation/product";
import type { CatalogFilterOption } from "@/lib/catalog";
import { listCategories, listProducts } from "./products";

export async function getCatalogFilters({
  brand,
  category,
}: ListProductsOptions) {
  const [products, categories] = await Promise.all([
    listProducts(),
    listCategories(),
  ]);
  const brands = brandSchema.array().parse(brandsData);
  const selectedBrand = brands.find((item) => item.slug === brand);
  const selectedCategory = categories.find((item) => item.slug === category);
  const invalid =
    (brand !== undefined && !selectedBrand) ||
    (category !== undefined && !selectedCategory);
  const title = invalid
    ? "Товары не найдены"
    : [selectedBrand?.name, selectedCategory?.name]
        .filter(Boolean)
        .join(" — ") || "Все часы и аксессуары";
  // Каталог включает все статусы наличия; счётчики страницы брендов отдельные.
  const byCategory = products.filter(
    (item) => category === undefined || item.category.slug === category,
  );
  const byBrand = products.filter(
    (item) => brand === undefined || item.brand.slug === brand,
  );
  const brandOptions: CatalogFilterOption[] = brands
    .filter((item) => item.slug !== "timez")
    .map((item) => ({
      slug: item.slug,
      name: item.name,
      count: byCategory.filter((product) => product.brand.slug === item.slug)
        .length,
    }));
  const categoryOptions: CatalogFilterOption[] = categories.map((item) => ({
    ...item,
    count: byBrand.filter((product) => product.category.slug === item.slug)
      .length,
  }));
  return {
    title,
    brands: brandOptions,
    categories: categoryOptions,
    allBrandsCount: byCategory.length,
    allCategoriesCount: byBrand.length,
  };
}
