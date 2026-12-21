import { beforeEach, expect, it, vi } from "vitest";
import { db, resetCatalogSource, source } from "../support/catalog-db";
import { product } from "../support/fixtures";
import {
  getMenuProducts,
  getPopularProducts,
  getProductBySlug,
  getProductsForCart,
  getSimilarProducts,
  listProducts,
} from "@/server/catalog/products";
vi.mock("@/server/db", () => ({ getDb: () => db }));
beforeEach(() => resetCatalogSource([]));

it.each([0, 1, 12, 13, 24, 25])(
  "страницы по 12, полный счётчик, без потерь и дублей: %i товаров",
  async (total) => {
    source.products = Array.from({ length: total }, (_, i) =>
      product(`p${String(i).padStart(3, "0")}`),
    );
    const all: string[] = [];
    for (let page = 1; page <= Math.max(1, Math.ceil(total / 12)); page++) {
      const result = await listProducts({ page });
      expect(result).toMatchObject({ total, page, pageSize: 12 });
      expect(result.products).toHaveLength(
        Math.min(12, Math.max(0, total - (page - 1) * 12)),
      );
      all.push(...result.products.map((p) => p.id));
      expect(db.product.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { deletedAt: null },
          orderBy: [{ id: "asc" }],
          skip: (page - 1) * 12,
          take: 12,
        }),
      );
      expect(db.product.count).toHaveBeenLastCalledWith({
        where: { deletedAt: null },
      });
    }
    expect(all).toEqual(source.products.map((p) => p.id));
    expect(new Set(all).size).toBe(total);
    expect(db.$transaction).toHaveBeenLastCalledWith(expect.any(Function), {
      isolationLevel: "RepeatableRead",
      maxWait: 10_000,
      timeout: 10_000,
    });
  },
);

it("страница вне диапазона ограничена последней, пустая выдача первой", async () => {
  source.products = Array.from({ length: 13 }, (_, i) => product(`p${i}`));
  expect(await listProducts({ page: Number.MAX_SAFE_INTEGER })).toMatchObject({
    total: 13,
    page: 2,
  });
  expect(db.product.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ skip: 12, take: 12 }),
  );
  expect(await listProducts({ brand: "missing", page: 50 })).toEqual({
    products: [],
    total: 0,
    page: 1,
    pageSize: 12,
  });
});

it.each(["price_asc", "price_desc"] as const)(
  "одинаковые цены не теряют товары между страницами: %s",
  async (sort) => {
    source.products = Array.from({ length: 25 }, (_, i) =>
      product(`p${String(24 - i).padStart(2, "0")}`),
    );
    const rows = [];
    for (let page = 1; page <= 3; page++)
      rows.push(...(await listProducts({ page, sort })).products);
    expect(rows.map((p) => p.id)).toEqual(
      source.products.map((p) => p.id).sort(),
    );
    expect(db.product.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        orderBy: [
          { price: sort === "price_asc" ? "asc" : "desc" },
          { id: "asc" },
        ],
      }),
    );
  },
);

it("count и страница используют одинаковые фильтры; OUT_OF_STOCK остаётся, deletedAt исключён", async () => {
  source.products = [
    product("ok"),
    product("sold", { availability: "OUT_OF_STOCK" }),
    { ...product("deleted"), deletedAt: new Date() },
    product("other", { brandSlug: "timex" }),
  ];
  const result = await listProducts({ brand: "casio", category: "digital" });
  expect(result.total).toBe(2);
  expect(result.products.map((p) => p.id)).toEqual(["ok", "sold"]);
  const where = {
    deletedAt: null,
    brand: { slug: "casio" },
    category: { slug: "digital" },
  };
  expect(db.product.count).toHaveBeenLastCalledWith({ where });
  expect(db.product.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({ where }),
  );
  expect(await getProductBySlug("fixture-deleted")).toBeNull();
  expect(await getSimilarProducts("fixture-deleted")).toEqual([]);
  expect(await getProductsForCart(["deleted"])).toEqual([]);
});

it("сохраняет DTO, явно преобразует Decimal и упорядочивает фото", async () => {
  source.products = [
    product("a", {
      price: 12.34,
      photos: [
        { path: "/last.png", position: 7 },
        { path: "/first.png", position: 0 },
      ],
    }),
  ];
  const actual = await getProductBySlug("fixture-a");
  expect(actual).toEqual({
    id: "a",
    slug: "fixture-a",
    name: "Тестовый товар a",
    price: 12.34,
    availability: "IN_STOCK",
    description: "",
    characteristics: [],
    brand: source.brands[0],
    category: source.categories[0],
    photos: [
      { path: "/first.png", position: 0 },
      { path: "/last.png", position: 7 },
    ],
  });
  expect(typeof actual?.price).toBe("number");
  expect(db.product.findUnique).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { slug: "fixture-a", deletedAt: null },
      select: expect.objectContaining({
        photos: {
          select: { path: true, position: true },
          orderBy: { position: "asc" },
        },
      }),
    }),
  );
});

it("отклоняет повреждённый JSON характеристик из БД", async () => {
  db.product.findUnique.mockResolvedValueOnce({
    id: "a",
    price: { toNumber: () => 1 },
    characteristics: [{ name: "Тип" }],
  });
  await expect(getProductBySlug("fixture-a")).rejects.toThrow();
});

it("меню содержит только нужные поля, одно первое фото и не более 6 товаров", async () => {
  source.products = Array.from({ length: 8 }, (_, i) =>
    product(`p${i}`, {
      photos: [
        { path: "/last.png", position: 2 },
        { path: "/first.png", position: 0 },
      ],
    }),
  );
  source.products.unshift({ ...product("deleted"), deletedAt: new Date() });
  const menu = await getMenuProducts();
  expect(menu).toHaveLength(6);
  expect(menu[0]).toEqual({
    id: "p0",
    slug: "fixture-p0",
    name: "Тестовый товар p0",
    price: 100,
    brand: { name: "Casio" },
    photos: [{ path: "/first.png" }],
  });
  expect(db.product.findMany).toHaveBeenLastCalledWith({
    where: { deletedAt: null },
    orderBy: { id: "asc" },
    take: 6,
    select: {
      id: true,
      slug: true,
      name: true,
      price: true,
      brand: { select: { name: true } },
      photos: { select: { path: true }, orderBy: { position: "asc" }, take: 1 },
    },
  });
  expect((await getPopularProducts()).map((p) => p.id)).toEqual(
    menu.map((p) => p.id),
  );
});

it("корзина получает товар за первой страницей и первое фото без ограничения каталога", async () => {
  source.products = Array.from({ length: 20 }, (_, i) =>
    product(`p${String(i).padStart(2, "0")}`),
  );
  expect((await listProducts()).products.some((p) => p.id === "p19")).toBe(
    false,
  );
  expect(await getProductsForCart(["p19", "p19"])).toEqual([
    {
      id: "p19",
      slug: "fixture-p19",
      name: "Casio Тестовый товар p19",
      price: 100,
      availability: "IN_STOCK",
      imageSrc: null,
    },
  ]);
  expect(db.product.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { id: { in: ["p19"] }, deletedAt: null },
    }),
  );
  expect(db.product.findMany.mock.lastCall?.[0]).not.toHaveProperty("take");
});
