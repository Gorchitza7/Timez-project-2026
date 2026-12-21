import "server-only";
import {
  listProductsOptionsSchema,
  type ListProductsOptions,
} from "@/lib/validation/product";
import { getDb } from "@/server/db";
import { brandOrder, categoryOrder, orderReferences } from "./references";

export async function getCatalogFilters(options: ListProductsOptions) {
  const { brand, category } = listProductsOptionsSchema.parse(options);
  const db = getDb();
  const [brandRows, categoryRows] = await Promise.all([
    db.brand.findMany({
      select: {
        slug: true,
        name: true,
        _count: {
          select: {
            products: {
              where: {
                deletedAt: null,
                ...(category === undefined
                  ? {}
                  : { category: { slug: category } }),
              },
            },
          },
        },
      },
    }),
    db.category.findMany({
      select: {
        slug: true,
        name: true,
        _count: {
          select: {
            products: {
              where: {
                deletedAt: null,
                ...(brand === undefined ? {} : { brand: { slug: brand } }),
              },
            },
          },
        },
      },
    }),
  ]);
  const brands = orderReferences(brandRows, brandOrder);
  const categories = orderReferences(categoryRows, categoryOrder);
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
  // Каталог учитывает все статусы, счётчики брендов — только доступные модели.
  return {
    title,
    brands: brands
      .filter((item) => item.slug !== "timez")
      .map(({ _count, ...item }) => ({ ...item, count: _count.products })),
    categories: categories.map(({ _count, ...item }) => ({
      ...item,
      count: _count.products,
    })),
    allBrandsCount: brands.reduce(
      (total, item) => total + item._count.products,
      0,
    ),
    allCategoriesCount: categories.reduce(
      (total, item) => total + item._count.products,
      0,
    ),
  };
}
