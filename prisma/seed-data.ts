import { readFile } from "node:fs/promises";
import { z } from "zod";
import {
  brandSchema,
  categorySchema,
  productDataSchema,
} from "../src/lib/validation/product";
import { shopInfoSchema } from "../src/lib/validation/shop-info";
import { Prisma } from "../src/server/generated/prisma/client";

const priceSchema = z
  .string()
  .max(100)
  .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/)
  .refine((source) => {
    const price = new Prisma.Decimal(source);
    return (
      price.isFinite() &&
      price.gte("0") &&
      price.lte("9999999999.99") &&
      price.decimalPlaces() <= 2
    );
  }, "Цена должна помещаться в Decimal(12,2) без округления");

const seedProductSchema = productDataSchema.extend({
  price: priceSchema,
  photos: z.array(
    z.strictObject({
      path: z.string().min(1),
      position: z.int().min(0).max(2_147_483_647),
    }),
  ),
});

const seedDataSchema = z
  .strictObject({
    brands: z.array(brandSchema),
    categories: z.array(categorySchema),
    products: z.array(seedProductSchema),
    shopInfo: shopInfoSchema,
  })
  .superRefine((data, ctx) => {
    function unique(values: (string | number)[], path: (string | number)[]) {
      if (new Set(values).size !== values.length) {
        ctx.addIssue({ code: "custom", path, message: "Повторяющийся ключ" });
      }
    }
    for (const key of ["brands", "categories", "products"] as const) {
      unique(
        data[key].map((item) => item.slug),
        [key],
      );
    }
    unique(
      data.products.map((item) => item.id),
      ["products"],
    );
    const brands = new Set(data.brands.map((item) => item.slug));
    const categories = new Set(data.categories.map((item) => item.slug));
    data.products.forEach((product, index) => {
      for (const [field, exists] of [
        ["brandSlug", brands.has(product.brandSlug)],
        ["categorySlug", categories.has(product.categorySlug)],
      ] as const) {
        if (!exists) {
          ctx.addIssue({
            code: "custom",
            path: ["products", index, field],
            message: "Связь отсутствует в JSON",
          });
        }
      }
      unique(
        product.photos.map((photo) => photo.position),
        ["products", index, "photos"],
      );
    });
  });

export type SeedData = z.infer<typeof seedDataSchema>;

/** Node 24 передаёт исходный числовой токен: округлённый value не используется. */
function parseJson(text: string): unknown {
  return JSON.parse(
    text,
    (key: string, value: unknown, context?: { source?: string }): unknown => {
      if (key !== "price") return value;
      // Строковые цены и runtime без context.source не принимаются молча.
      return typeof value === "number" ? (context?.source ?? null) : null;
    },
  );
}

export function parseSeedData(files: {
  brands: string;
  categories: string;
  products: string;
  shopInfo: string;
}): SeedData {
  return seedDataSchema.parse({
    brands: parseJson(files.brands),
    categories: parseJson(files.categories),
    products: parseJson(files.products),
    shopInfo: parseJson(files.shopInfo),
  });
}

export async function loadSeedData(): Promise<SeedData> {
  const [brands, categories, products, shopInfo] = await Promise.all(
    ["brands", "categories", "products", "shop-info"].map(async (name) =>
      readFile(new URL(`./data/${name}.json`, import.meta.url), "utf8"),
    ),
  );
  return parseSeedData({ brands, categories, products, shopInfo });
}
