import { expect, it } from "vitest";
import { buildCartCheckResult } from "@/server/catalog/products";
import { cartProduct } from "../support/fixtures";

it("считает позиции и итог по актуальной серверной цене в копейках", () => {
  const result = buildCartCheckResult(
    [
      { productId: "a", quantity: 3 },
      { productId: "b", quantity: 2 },
    ],
    [
      cartProduct("a", { price: 0.1 }),
      cartProduct("b", { price: 12.34, availability: "ON_ORDER" }),
    ],
  );
  expect(result.items.map((i) => i.lineTotal)).toEqual([0.3, 24.68]);
  expect(result.total).toBe(24.98);
});
it("исключает удалённые и отсутствующие товары из итога, сохраняя порядок", () => {
  const items = [
    { productId: "removed", quantity: 2 },
    { productId: "sold", quantity: 10 },
    { productId: "a", quantity: 3 },
  ];
  const result = buildCartCheckResult(items, [
    cartProduct("a", { price: 125 }),
    cartProduct("sold", { availability: "OUT_OF_STOCK" }),
  ]);
  expect(result.items.map((i) => i.status)).toEqual([
    "removed",
    "out_of_stock",
    "ok",
  ]);
  expect(result.items.map((i) => i.lineTotal)).toEqual([null, null, 375]);
  expect(result.total).toBe(375);
  expect(result.items[0].product).toBeNull();
  expect(items[0]).toEqual({ productId: "removed", quantity: 2 });
});
it("считает нулевой итог для пустой корзины", () =>
  expect(buildCartCheckResult([], [cartProduct()])).toEqual({
    items: [],
    total: 0,
  }));
