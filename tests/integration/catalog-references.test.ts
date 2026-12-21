import { beforeEach, expect, it, vi } from "vitest";
import { getCatalogFilters } from "@/server/catalog/filters";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import {
  getAvailableCategoryCount,
  listCategories,
} from "@/server/catalog/products";
import { getShopInfo } from "@/server/shop/shop-info";
import { db, resetCatalogSource, source } from "../support/catalog-db";
import { product } from "../support/fixtures";
vi.mock("@/server/db", () => ({ getDb: () => db }));
beforeEach(() => resetCatalogSource([]));

it("счётчики фильтров учитывают противоположный фильтр, все статусы и весь каталог", async () => {
  source.products = [
    ...Array.from({ length: 13 }, (_, i) => product(`a${i}`)),
    product("sold", { availability: "OUT_OF_STOCK" }),
    product("sport", { categorySlug: "sport" }),
    product("timex", { brandSlug: "timex" }),
    product("accessory", { brandSlug: "timez", categorySlug: "accessories" }),
    { ...product("deleted"), deletedAt: new Date() },
  ];
  const filters = await getCatalogFilters({
    brand: "casio",
    category: "digital",
    page: 2,
  });
  expect(filters.title).toBe("Casio — Цифровые");
  expect(filters.brands.find((p) => p.slug === "casio")?.count).toBe(14);
  expect(filters.brands.find((p) => p.slug === "timex")?.count).toBe(1);
  expect(filters.brands.some((p) => p.slug === "timez")).toBe(false);
  expect(filters.categories.find((p) => p.slug === "digital")?.count).toBe(14);
  expect(filters.categories.find((p) => p.slug === "sport")?.count).toBe(1);
  expect(filters.categories.find((p) => p.slug === "accessories")?.count).toBe(
    0,
  );
  expect(filters.allBrandsCount).toBe(15);
  expect(filters.allCategoriesCount).toBe(15);
  expect(db.brand.findMany).toHaveBeenLastCalledWith({
    select: {
      slug: true,
      name: true,
      _count: {
        select: {
          products: {
            where: { deletedAt: null, category: { slug: "digital" } },
          },
        },
      },
    },
  });
  expect(db.category.findMany).toHaveBeenLastCalledWith({
    select: {
      slug: true,
      name: true,
      _count: {
        select: {
          products: { where: { deletedAt: null, brand: { slug: "casio" } } },
        },
      },
    },
  });
  expect(db.product.findMany).not.toHaveBeenCalled();
  const all = await getCatalogFilters({});
  expect(all.allBrandsCount).toBe(17);
  expect(all.allCategoriesCount).toBe(17);
  expect((await getCatalogFilters({ brand: "missing" })).title).toBe(
    "Товары не найдены",
  );
  expect(
    (await getCatalogFilters({ category: "missing" })).allBrandsCount,
  ).toBe(0);
});

it("страница брендов и плашки считают только доступные, не удалённые товары", async () => {
  source.products = [
    product("a"),
    product("on-order", { availability: "ON_ORDER" }),
    product("sold", { availability: "OUT_OF_STOCK" }),
    { ...product("deleted"), deletedAt: new Date() },
  ];
  const brands = await getBrandsWithCounts();
  expect(brands.map((b) => b.slug)).toEqual([
    "casio",
    "timex",
    "orient",
    "seiko",
  ]);
  expect(brands.map((b) => b.availableProductCount)).toEqual([2, 0, 0, 0]);
  expect(await getAvailableCategoryCount()).toBe(2);
  expect(await getAvailableCategoryCount("sport")).toBe(0);
  expect(db.product.count).toHaveBeenLastCalledWith({
    where: {
      deletedAt: null,
      availability: { in: ["IN_STOCK", "ON_ORDER"] },
      category: { slug: "sport" },
    },
  });
  expect(db.brand.findMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { showOnBrandsPage: true },
      select: expect.objectContaining({
        _count: {
          select: {
            products: {
              where: {
                deletedAt: null,
                availability: { in: ["IN_STOCK", "ON_ORDER"] },
              },
            },
          },
        },
      }),
    }),
  );
});

it("сохраняет порядок категорий независимо от порядка БД", async () => {
  source.categories.reverse();
  expect((await listCategories()).map((c) => c.slug)).toEqual([
    "digital",
    "sport",
    "classic",
    "automatic",
    "accessories",
  ]);
});

it("читает единственную запись магазина без служебных полей", async () => {
  expect(await getShopInfo()).toEqual(source.shop);
  expect(db.shopInfo.findUnique).toHaveBeenCalledWith({
    where: { id: 1 },
    select: { title: true, text: true, images: true, contacts: true },
  });
});
it("пустые поля магазина допустимы; отсутствие записи и неверные контакты — ошибки", async () => {
  source.shop = {
    title: "",
    text: "",
    images: [],
    contacts: {
      phone: "",
      email: "",
      address: "",
      workingHours: "",
      telegram: "",
      instagram: "",
    },
  };
  expect(await getShopInfo()).toEqual(source.shop);
  source.shop = null;
  await expect(getShopInfo()).rejects.toThrow(
    "Информация о магазине не заполнена.",
  );
  source.shop = {
    title: "",
    text: "",
    images: [],
    contacts: { email: "invalid" },
  };
  await expect(getShopInfo()).rejects.toThrow();
});
