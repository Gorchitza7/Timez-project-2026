import "server-only";
import productsData from "../../../prisma/data/products.json";
import brandsData from "../../../prisma/data/brands.json";
import categoriesData from "../../../prisma/data/categories.json";
import {
  catalogDataSchema,
  listProductsOptionsSchema,
  type Category,
  type ListProductsOptions,
  type Product,
} from "@/lib/validation/product";

/**
 * В пункте 16 сохраняются сигнатуры, возвращаемые типы и порядок:
 * default — id ASC; price_asc/price_desc — цена, затем id ASC.
 * Prisma Decimal преобразуется в number; удалённые товары исключаются в БД.
 */
export async function listProducts(
  options: ListProductsOptions = {},
): Promise<Product[]> {
  const {
    brand,
    category,
    sort = "default",
  } = listProductsOptionsSchema.parse(options);
  const data = catalogDataSchema.parse({
    products: productsData,
    brands: brandsData,
    categories: categoriesData,
  });
  return data.products
    .filter(
      (product) =>
        (brand === undefined || product.brandSlug === brand) &&
        (category === undefined || product.categorySlug === category),
    )
    .sort((a, b) => {
      const priceOrder =
        sort === "price_asc"
          ? a.price - b.price
          : sort === "price_desc"
            ? b.price - a.price
            : 0;
      return priceOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    })
    .map(({ brandSlug, categorySlug, ...product }) => {
      const brand = data.brands.find((item) => item.slug === brandSlug);
      const category = data.categories.find(
        (item) => item.slug === categorySlug,
      );
      if (!brand || !category) throw new Error("Некорректные связи товара");
      return {
        ...product,
        brand,
        category,
        photos: product.photos.sort((a, b) => a.position - b.position),
      };
    });
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const products = await listProducts();
  return products.find((product) => product.slug === slug) ?? null;
}

export async function getAvailableCategoryCount(
  category: string,
): Promise<number> {
  const products = await listProducts({ category });
  return products.filter(
    (product) =>
      product.availability === "IN_STOCK" ||
      product.availability === "ON_ORDER",
  ).length;
}

export async function getSimilarProducts(slug: string): Promise<Product[]> {
  const products = await listProducts();
  const current = products.find((product) => product.slug === slug);
  if (!current) return [];
  const available = products.filter(
    (product) =>
      product.id !== current.id && product.availability !== "OUT_OF_STOCK",
  );
  const sameCategory = available.filter(
    (product) => product.category.slug === current.category.slug,
  );
  return (
    sameCategory.length > 0
      ? sameCategory
      : available.filter((product) => product.brand.slug === current.brand.slug)
  ).slice(0, 4);
}

export async function listCategories(): Promise<Category[]> {
  return catalogDataSchema.parse({
    products: productsData,
    brands: brandsData,
    categories: categoriesData,
  }).categories;
}
