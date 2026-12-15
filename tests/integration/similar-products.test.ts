import { beforeEach, expect, it, vi } from "vitest";
import { product, type ProductData } from "../support/fixtures";

const source = vi.hoisted(() => ({ products: [] as ProductData[] }));
vi.mock("../../prisma/data/products.json", () => ({
  default: source.products,
}));
import { getSimilarProducts, listProducts } from "@/server/catalog/products";

beforeEach(() => {
  source.products.splice(0);
});
it("выбирает до четырёх доступных товаров категории без текущего", async () => {
  source.products.push(
    product("current"),
    product("sold", { availability: "OUT_OF_STOCK" }),
    product("brand", { categorySlug: "sport" }),
    ...["a", "b", "c", "d", "e"].map((id) =>
      product(id, { availability: id === "a" ? "ON_ORDER" : "IN_STOCK" }),
    ),
  );
  const result = await getSimilarProducts("fixture-current");
  expect(result).toHaveLength(4);
  expect(result.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
  expect(result.every((p) => p.category.slug === "digital")).toBe(true);
});
it("при отсутствии доступных товаров категории использует тот же бренд", async () => {
  source.products.push(
    product("current"),
    product("sold", { availability: "OUT_OF_STOCK" }),
    product("same-brand", { categorySlug: "sport", availability: "ON_ORDER" }),
    product("other-brand", { brandSlug: "timex", categorySlug: "sport" }),
  );
  expect(
    (await getSimilarProducts("fixture-current")).map((p) => p.id),
  ).toEqual(["same-brand"]);
});
it("не дополняет непустую категорию товарами другой категории", async () => {
  source.products.push(
    product("current"),
    product("same-category", { brandSlug: "timex" }),
    product("same-brand", { categorySlug: "sport" }),
  );
  expect(
    (await getSimilarProducts("fixture-current")).map((p) => p.id),
  ).toEqual(["same-category"]);
});
it("возвращает пустой список для удалённого товара или отсутствия похожих", async () => {
  source.products.push(product("current"));
  expect(await getSimilarProducts("removed")).toEqual([]);
  expect(await getSimilarProducts("fixture-current")).toEqual([]);
});
it.each(["default", "price_asc", "price_desc"] as const)(
  "при одинаковой цене стабилизирует %s по ID",
  async (sort) => {
    source.products.push(product("z"), product("a"), product("m"));
    expect((await listProducts({ sort })).map((p) => p.id)).toEqual([
      "a",
      "m",
      "z",
    ]);
  },
);
