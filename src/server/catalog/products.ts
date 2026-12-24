import "server-only";
import { CATALOG_PAGE_SIZE, POPULAR_MODELS_LIMIT } from "@/lib/constants";
import type {
  CartItem,
  CartProduct,
  CartCheckData,
  CheckedCartItem,
} from "@/lib/validation/cart";
import {
  listProductsOptionsSchema,
  productDataSchema,
  type Category,
  type ListProductsOptions,
  type MenuProduct,
  type Product,
  type ProductPage,
} from "@/lib/validation/product";
import { getDb } from "@/server/db";
import { getProductImageUrl } from "@/server/integrations/storage";
import type { Prisma } from "@/server/generated/prisma/client";
import {
  brandSelect,
  categorySelect,
  categoryOrder,
  orderReferences,
} from "./references";

const productSelect = {
  id: true,
  slug: true,
  name: true,
  price: true,
  availability: true,
  description: true,
  characteristics: true,
  brand: { select: brandSelect },
  category: { select: categorySelect },
  photos: {
    select: { path: true, position: true },
    orderBy: { position: "asc" },
  },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

function toProduct(row: ProductRow): Product {
  return {
    ...row,
    photos: row.photos.map((photo) => ({
      ...photo,
      path: getProductImageUrl(photo.path),
    })),
    price: row.price.toNumber(),
    characteristics: productDataSchema.shape.characteristics.parse(
      row.characteristics,
    ),
  };
}

export async function listProducts(
  options: ListProductsOptions = {},
): Promise<ProductPage> {
  const {
    brand,
    category,
    sort = "default",
    page: requestedPage = 1,
  } = listProductsOptionsSchema.parse(options);
  const where: Prisma.ProductWhereInput = {
    deletedAt: null,
    ...(brand === undefined ? {} : { brand: { slug: brand } }),
    ...(category === undefined ? {} : { category: { slug: category } }),
  };
  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    sort === "default"
      ? [{ id: "asc" }]
      : [{ price: sort === "price_asc" ? "asc" : "desc" }, { id: "asc" }];
  // Один снимок для total и страницы, в том числе при параллельном удалении товара.
  return getDb().$transaction(
    async (tx) => {
      const total = await tx.product.count({ where });
      const page = Math.min(
        requestedPage,
        Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE)),
      );
      const rows = await tx.product.findMany({
        where,
        orderBy,
        select: productSelect,
        skip: (page - 1) * CATALOG_PAGE_SIZE,
        take: CATALOG_PAGE_SIZE,
      });
      return {
        products: rows.map(toProduct),
        total,
        page,
        pageSize: CATALOG_PAGE_SIZE,
      };
    },
    { isolationLevel: "RepeatableRead", maxWait: 10_000, timeout: 10_000 },
  );
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const product = await getDb().product.findUnique({
    where: { slug, deletedAt: null },
    select: productSelect,
  });
  return product ? toProduct(product) : null;
}

export async function getPopularProducts(): Promise<Product[]> {
  const rows = await getDb().product.findMany({
    where: { deletedAt: null },
    orderBy: { id: "asc" },
    take: POPULAR_MODELS_LIMIT,
    select: productSelect,
  });
  return rows.map(toProduct);
}

export async function getMenuProducts(): Promise<MenuProduct[]> {
  const rows = await getDb().product.findMany({
    where: { deletedAt: null },
    orderBy: { id: "asc" },
    take: POPULAR_MODELS_LIMIT,
    select: {
      id: true,
      slug: true,
      name: true,
      price: true,
      brand: { select: { name: true } },
      photos: { select: { path: true }, orderBy: { position: "asc" }, take: 1 },
    },
  });
  return rows.map((row) => ({
    ...row,
    photos: row.photos.map((photo) => ({
      path: getProductImageUrl(photo.path),
    })),
    price: row.price.toNumber(),
  }));
}

export async function getAvailableCategoryCount(
  category?: string,
): Promise<number> {
  return getDb().product.count({
    where: {
      deletedAt: null,
      availability: { in: ["IN_STOCK", "ON_ORDER"] },
      ...(category === undefined ? {} : { category: { slug: category } }),
    },
  });
}

export async function getSimilarProducts(slug: string): Promise<Product[]> {
  const db = getDb();
  const current = await db.product.findUnique({
    where: { slug, deletedAt: null },
    select: { id: true, categoryId: true, brandId: true },
  });
  if (!current) return [];
  const where: Prisma.ProductWhereInput = {
    deletedAt: null,
    id: { not: current.id },
    availability: { in: ["IN_STOCK", "ON_ORDER"] },
  };
  const query = {
    orderBy: { id: "asc" },
    take: 4,
    select: productSelect,
  } satisfies Prisma.ProductFindManyArgs;
  const categoryProducts = await db.product.findMany({
    ...query,
    where: { ...where, categoryId: current.categoryId },
  });
  const rows =
    categoryProducts.length > 0
      ? categoryProducts
      : await db.product.findMany({
          ...query,
          where: { ...where, brandId: current.brandId },
        });
  return rows.map(toProduct);
}

export async function listCategories(): Promise<Category[]> {
  return orderReferences(
    await getDb().category.findMany({ select: categorySelect }),
    categoryOrder,
  );
}

/** Выборка по ID независима от пагинации. Контракт проверки корзины не меняется. */
export async function getProductsForCart(
  ids: readonly string[],
): Promise<CartProduct[]> {
  if (ids.length === 0) return [];
  const rows = await getDb().product.findMany({
    where: { id: { in: [...new Set(ids)] }, deletedAt: null },
    orderBy: { id: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      price: true,
      availability: true,
      brand: { select: { slug: true, name: true } },
      photos: { select: { path: true }, orderBy: { position: "asc" }, take: 1 },
    },
  });
  return rows.map((product) => ({
    id: product.id,
    slug: product.slug,
    name:
      product.brand.slug === "timez"
        ? product.name
        : `${product.brand.name} ${product.name}`,
    imageSrc: product.photos[0]
      ? getProductImageUrl(product.photos[0].path)
      : null,
    price: product.price.toNumber(),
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
