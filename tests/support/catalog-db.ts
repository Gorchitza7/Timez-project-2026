import { vi } from "vitest";
import { Prisma } from "@/server/generated/prisma/client";
import rawBrands from "../../prisma/data/brands.json";
import rawCategories from "../../prisma/data/categories.json";
import rawProducts from "../../prisma/data/products.json";
import rawShop from "../../prisma/data/shop-info.json";
import {
  productDataSchema,
  type Brand,
  type Category,
} from "@/lib/validation/product";
import type { ProductData } from "./fixtures";

export type FixtureProduct = ProductData & { deletedAt?: Date | null };
export const source: {
  products: FixtureProduct[];
  brands: Brand[];
  categories: Category[];
  shop: unknown;
} = { products: [], brands: [], categories: [], shop: null };

export function resetCatalogSource(
  products: FixtureProduct[] = productDataSchema.array().parse(rawProducts),
) {
  source.products = structuredClone(products);
  source.brands = structuredClone(rawBrands);
  source.categories = structuredClone(rawCategories);
  source.shop = structuredClone(rawShop);
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Некорректный запрос фикстуры");
  return value as Record<string, unknown>;
}

/** Только операции, используемые каталогом. Неизвестные условия не игнорируются. */
function matches(
  product: FixtureProduct,
  where: Prisma.ProductWhereInput = {},
): boolean {
  return Object.entries(where).every(([key, condition]) => {
    switch (key) {
      case "deletedAt":
        if (condition !== null)
          throw new Error("Неизвестный deletedAt в фикстуре");
        return product.deletedAt == null;
      case "slug":
        return product.slug === condition;
      case "brand":
        return product.brandSlug === record(condition).slug;
      case "category":
        return product.categorySlug === record(condition).slug;
      case "brandId":
        return `brand-${product.brandSlug}` === condition;
      case "categoryId":
        return `category-${product.categorySlug}` === condition;
      case "availability": {
        if (typeof condition === "string")
          return product.availability === condition;
        const values = record(condition).in;
        if (!Array.isArray(values))
          throw new Error("Неизвестный фильтр наличия");
        return values.includes(product.availability);
      }
      case "id": {
        if (typeof condition === "string") return product.id === condition;
        const filter = record(condition);
        if ("not" in filter) return product.id !== filter.not;
        if (Array.isArray(filter.in)) return filter.in.includes(product.id);
        throw new Error("Неизвестный фильтр ID");
      }
      default:
        throw new Error(`Неподдерживаемое условие фикстуры: ${key}`);
    }
  });
}

function row(product: FixtureProduct) {
  const { brandSlug, categorySlug, deletedAt, ...data } = product;
  const brand = source.brands.find((item) => item.slug === brandSlug);
  const category = source.categories.find((item) => item.slug === categorySlug);
  if (!brand || !category) throw new Error("Нет справочника фикстуры");
  return {
    ...data,
    price: new Prisma.Decimal(String(data.price)),
    deletedAt: deletedAt ?? null,
    brandId: `brand-${brandSlug}`,
    categoryId: `category-${categorySlug}`,
    brand,
    category,
  };
}

function project(
  value: Record<string, unknown>,
  select: unknown,
): Record<string, unknown> {
  if (!select) throw new Error("Запрос каталога должен явно выбирать поля");
  return Object.fromEntries(
    Object.entries(record(select))
      .filter(([, option]) => option !== false)
      .map(([key, option]) => {
        if (!(key in value)) throw new Error(`Нет поля фикстуры: ${key}`);
        if (option === true) return [key, value[key]];
        const nested = record(option);
        if (Array.isArray(value[key])) {
          if (key !== "photos") throw new Error("Неизвестная связь фикстуры");
          if (record(nested.orderBy).position !== "asc")
            throw new Error("Ожидается порядок фото position ASC");
          const photos = (value[key] as ProductData["photos"]).toSorted(
            (a, b) => a.position - b.position,
          );
          return [
            key,
            photos
              .slice(
                0,
                typeof nested.take === "number" ? nested.take : undefined,
              )
              .map((photo) => project(photo, nested.select)),
          ];
        }
        return [key, project(record(value[key]), nested.select)];
      }),
  );
}

function findProducts(args: Prisma.ProductFindManyArgs) {
  const rows = source.products.filter((item) => matches(item, args.where));
  const order = Array.isArray(args.orderBy)
    ? args.orderBy
    : args.orderBy
      ? [args.orderBy]
      : [];
  rows.sort((a, b) => {
    for (const clause of order) {
      for (const [key, direction] of Object.entries(clause)) {
        if (key !== "id" && key !== "price")
          throw new Error("Неизвестная сортировка фикстуры");
        const result = a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0;
        if (result) return direction === "desc" ? -result : result;
      }
    }
    return 0;
  });
  const start = args.skip ?? 0;
  return rows
    .slice(start, args.take === undefined ? undefined : start + args.take)
    .map((item) => project(row(item), args.select));
}

function referenceRows(
  kind: "brand" | "category",
  args: Prisma.BrandFindManyArgs | Prisma.CategoryFindManyArgs,
) {
  const items = kind === "brand" ? source.brands : source.categories;
  const where = args.where ? record(args.where) : {};
  return items
    .filter((item) =>
      Object.entries(where).every(
        ([key, value]) => record(item)[key] === value,
      ),
    )
    .map((item) => {
      const select = { ...record(args.select) };
      let count: number | undefined;
      if (select._count) {
        const condition = record(record(record(select._count).select).products)
          .where as Prisma.ProductWhereInput;
        count = source.products.filter(
          (p) =>
            (kind === "brand" ? p.brandSlug : p.categorySlug) === item.slug &&
            matches(p, condition),
        ).length;
        delete select._count;
      }
      const result = project(record(item), select);
      return count === undefined
        ? result
        : { ...result, _count: { products: count } };
    });
}

export const db = {
  product: {
    findMany: vi.fn(async (args: Prisma.ProductFindManyArgs) =>
      findProducts(args),
    ),
    count: vi.fn(
      async (args: Prisma.ProductCountArgs) =>
        source.products.filter((p) => matches(p, args.where)).length,
    ),
    findUnique: vi.fn(async (args: Prisma.ProductFindUniqueArgs) => {
      const item = source.products.find((p) => matches(p, args.where));
      return item ? project(row(item), args.select) : null;
    }),
  },
  brand: {
    findMany: vi.fn(async (args: Prisma.BrandFindManyArgs) =>
      referenceRows("brand", args),
    ),
  },
  category: {
    findMany: vi.fn(async (args: Prisma.CategoryFindManyArgs) =>
      referenceRows("category", args),
    ),
  },
  shopInfo: {
    findUnique: vi.fn(async (args: Prisma.ShopInfoFindUniqueArgs) => {
      if (args.where.id !== 1) throw new Error("Неизвестная запись магазина");
      return source.shop;
    }),
  },
  $transaction: vi.fn(
    async <T>(
      run: (client: { product: typeof db.product }) => Promise<T>,
      options: unknown,
    ): Promise<T> => {
      if (record(options).isolationLevel !== "RepeatableRead")
        throw new Error("Ожидается согласованный снимок каталога");
      return run({ product: db.product });
    },
  ),
};
