import { expect, it } from "vitest";
import {
  cartCheckResponseSchema,
  cartItemsSchema,
} from "@/lib/validation/cart";
import { cartResponse } from "../../support/fixtures";

it("принимает 50 уникальных позиций на границах количества", () => {
  expect(
    cartItemsSchema.safeParse(
      Array.from({ length: 50 }, (_, i) => ({
        productId: `p${i}`,
        quantity: i % 2 ? 1 : 10,
      })),
    ).success,
  ).toBe(true);
});
it("обрезает пробелы ID и обнаруживает дубли после нормализации", () => {
  expect(cartItemsSchema.parse([{ productId: " a ", quantity: 1 }])).toEqual([
    { productId: "a", quantity: 1 },
  ]);
  expect(
    cartItemsSchema.safeParse([
      { productId: " a ", quantity: 1 },
      { productId: "a", quantity: 2 },
    ]).success,
  ).toBe(false);
});
it.each([
  null,
  {},
  "a",
  [{ productId: "", quantity: 1 }],
  [{ productId: 1, quantity: 1 }],
])("отклоняет неверный запрос %#", (value) =>
  expect(cartItemsSchema.safeParse(value).success).toBe(false),
);
it("принимает контракт ответа с доступной, отсутствующей и удалённой позицией", () => {
  const response = cartResponse([{ productId: "a", quantity: 2 }]);
  response.data.items.push({
    productId: "b",
    quantity: 1,
    status: "out_of_stock",
    product: {
      ...response.data.items[0].product!,
      id: "b",
      availability: "OUT_OF_STOCK",
    },
    lineTotal: null,
  });
  response.data.items.push({
    productId: "c",
    quantity: 1,
    status: "removed",
    product: null,
    lineTotal: null,
  });
  expect(cartCheckResponseSchema.safeParse(response).success).toBe(true);
});
it.each([
  { success: false, data: { items: [], total: 0 } },
  { success: true, data: { items: [], total: -1 } },
  {
    success: true,
    data: {
      items: [
        {
          productId: "a",
          quantity: 1,
          status: "removed",
          product: null,
          lineTotal: 100,
        },
      ],
      total: 0,
    },
  },
  { success: true, data: { items: [], total: 0, internal: true } },
])("отклоняет повреждённый ответ %#", (value) =>
  expect(cartCheckResponseSchema.safeParse(value).success).toBe(false),
);
