import "server-only";
import productsData from "../../../prisma/data/products.json";
import brandsData from "../../../prisma/data/brands.json";
import categoriesData from "../../../prisma/data/categories.json";
import type {
  CartItem,
  CartProduct,
  CartCheckData,
  CheckedCartItem,
} from "@/lib/validation/cart";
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

/** The temporary catalogue source is replaced by a DB query in step 17. */
export async function getProductsForCart(
  ids: readonly string[],
): Promise<CartProduct[]> {
  const requested = new Set(ids);
  return (await listProducts())
    .filter((product) => requested.has(product.id))
    .map((product) => ({
      id: product.id,
      slug: product.slug,
      name:
        product.brand.slug === "timez"
          ? product.name
          : `${product.brand.name} ${product.name}`,
      imageSrc: product.photos[0]?.path ?? null,
      price: product.price,
      availability: product.availability,
    }));
}

export function buildCartCheckResult(
  items: readonly CartItem[],
  products: readonly CartProduct[],
): CartCheckData {
  const byId = new Map(products.map((product) => [product.id, product]));
  let totalCents = 0;
  const checked = items.map((item): CheckedCartItem => {
    const product = byId.get(item.productId);
    if (!product)
      return { ...item, status: "removed", product: null, lineTotal: null };
    if (product.availability === "OUT_OF_STOCK") {
      return { ...item, status: "out_of_stock", product, lineTotal: null };
    }
    const lineCents = Math.round(product.price * 100) * item.quantity;
    totalCents += lineCents;
    return { ...item, status: "ok", product, lineTotal: lineCents / 100 };
  });
  return { items: checked, total: totalCents / 100 };
}
