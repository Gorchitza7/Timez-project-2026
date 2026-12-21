import { beforeEach, describe, expect, it, vi } from "vitest";
import rawProducts from "../../prisma/data/products.json";
import {
  getProductBySlug,
  getProductsForCart,
  listProducts,
} from "@/server/catalog/products";

import { db, resetCatalogSource } from "../support/catalog-db";
import type { ListProductsOptions } from "@/lib/validation/product";
vi.mock("@/server/db", () => ({ getDb: () => db }));
beforeEach(() => resetCatalogSource());

async function allProducts(options: ListProductsOptions = {}) {
  const first = await listProducts(options);
  const products = [...first.products];
  for (let page = 2; page <= Math.ceil(first.total / first.pageSize); page++) {
    const next = await listProducts({ ...options, page });
    expect(next.total).toBe(first.total);
    products.push(...next.products);
  }
  expect(products).toHaveLength(first.total);
  expect(new Set(products.map((p) => p.id)).size).toBe(first.total);
  return products;
}

describe("каталог БД с JSON-фикстурами без подключения", () => {
  it("возвращает все товары в стабильном порядке ID", async () => {
    const before = JSON.stringify(rawProducts);
    const result = await allProducts();
    expect(result.map((item) => item.id)).toEqual(
      rawProducts.map((item) => item.id).sort(),
    );
    expect(result.length).toBeGreaterThan(0);
    expect(JSON.stringify(rawProducts)).toBe(before);
  });
  it.each([
    { brand: "casio" },
    { category: "sport" },
    { brand: "casio", category: "sport" },
  ])("применяет фильтры %j", async (options) => {
    const result = await allProducts(options);
    const expected = rawProducts.filter(
      (p) =>
        (!options.brand || p.brandSlug === options.brand) &&
        (!options.category || p.categorySlug === options.category),
    );
    expect(result.map((p) => p.id).sort()).toEqual(
      expected.map((p) => p.id).sort(),
    );
    expect(result.length).toBeGreaterThan(0);
  });
  it.each(["price_asc", "price_desc"] as const)(
    "сортирует по цене: %s",
    async (sort) => {
      const result = await allProducts({ sort });
      const prices = result.map((p) => p.price);
      expect(prices).toEqual(
        [...prices].sort((a, b) => (sort === "price_asc" ? a - b : b - a)),
      );
      expect(result).toHaveLength(rawProducts.length);
    },
  );
  it("для неизвестного фильтра возвращает пустой список", async () =>
    expect(await listProducts({ brand: "missing" })).toEqual({
      products: [],
      total: 0,
      page: 1,
      pageSize: 12,
    }));
  it("находит товар по slug и возвращает null для отсутствующего", async () => {
    const raw = rawProducts[0];
    expect(await getProductBySlug(raw.slug)).toMatchObject({
      id: raw.id,
      price: raw.price,
      brand: { slug: raw.brandSlug },
      category: { slug: raw.categorySlug },
    });
    expect(await getProductBySlug("missing-product")).toBeNull();
  });
  it("выбирает для корзины только запрошенные существующие товары, без дублей", async () => {
    const first = rawProducts[0];
    const result = await getProductsForCart([first.id, first.id, "removed"]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: first.id,
      price: first.price,
      availability: first.availability,
    });
    expect(await getProductsForCart([])).toEqual([]);
  });
});
