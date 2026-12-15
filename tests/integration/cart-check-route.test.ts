import { beforeEach, expect, it, vi } from "vitest";
import { product, type ProductData } from "../support/fixtures";

const source = vi.hoisted(() => ({ products: [] as ProductData[] }));
vi.mock("../../prisma/data/products.json", () => ({
  default: source.products,
}));
import { POST } from "@/app/api/cart/check/route";
import * as catalog from "@/server/catalog/products";

const request = (body: unknown) =>
  new Request("http://localhost/api/cart/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  source.products.splice(
    0,
    source.products.length,
    product("a", { price: 12.34 }),
    product("b", { availability: "ON_ORDER", price: 10 }),
  );
});

it("проверяет корректный запрос через серверный каталог и расчёт", async () => {
  const response = await POST(
    request([
      { productId: "a", quantity: 3 },
      { productId: "b", quantity: 2 },
    ]),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toMatchObject({
    success: true,
    data: {
      total: 57.02,
      items: [
        { productId: "a", quantity: 3, status: "ok", lineTotal: 37.02 },
        { productId: "b", quantity: 2, status: "ok", lineTotal: 20 },
      ],
    },
  });
});
it.each([
  null,
  {},
  [{ productId: "a", quantity: 0 }],
  [{ productId: "a", quantity: 11 }],
  [{ productId: "a", quantity: 1.5 }],
  [{ productId: "a", quantity: "2" }],
  [{ productId: "a", quantity: 1, price: 1 }],
  [
    { productId: "a", quantity: 1 },
    { productId: " a ", quantity: 2 },
  ],
  Array.from({ length: 51 }, (_, i) => ({ productId: `p${i}`, quantity: 1 })),
])("возвращает 400 для невалидного запроса %#", async (body) => {
  const response = await POST(request(body));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    success: false,
    error: { code: "VALIDATION_ERROR" },
  });
});
it("возвращает 400 для повреждённого JSON", async () => {
  const response = await POST(
    new Request("http://localhost/api/cart/check", {
      method: "POST",
      body: "{broken",
    }),
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    success: false,
    error: { code: "INVALID_JSON" },
  });
});
it("принимает пустую корзину и ровно 50 позиций", async () => {
  expect(await (await POST(request([]))).json()).toEqual({
    success: true,
    data: { items: [], total: 0 },
  });
  expect(
    (
      await POST(
        request(
          Array.from({ length: 50 }, (_, i) => ({
            productId: `p${i}`,
            quantity: 10,
          })),
        ),
      )
    ).status,
  ).toBe(200);
});
it("несуществующий и удалённый из источника товар имеют статус removed", async () => {
  source.products.splice(0, 1);
  const response = await POST(
    request([
      { productId: "a", quantity: 1 },
      { productId: "missing", quantity: 2 },
    ]),
  );
  expect(await response.json()).toEqual({
    success: true,
    data: {
      items: [
        {
          productId: "a",
          quantity: 1,
          status: "removed",
          product: null,
          lineTotal: null,
        },
        {
          productId: "missing",
          quantity: 2,
          status: "removed",
          product: null,
          lineTotal: null,
        },
      ],
      total: 0,
    },
  });
});
it("повторная проверка использует изменённую цену и наличие источника", async () => {
  const items = [
    { productId: "a", quantity: 2 },
    { productId: "b", quantity: 1 },
  ];
  expect(await (await POST(request(items))).json()).toMatchObject({
    data: { total: 34.68 },
  });
  source.products[0].price = 20.55;
  source.products[1].availability = "OUT_OF_STOCK";
  const response = await POST(request(items));
  expect(await response.json()).toMatchObject({
    data: {
      total: 41.1,
      items: [
        { status: "ok", product: { price: 20.55 }, lineTotal: 41.1 },
        { status: "out_of_stock", lineTotal: null },
      ],
    },
  });
});
it("getProductsForCart отражает изменения источника и не дублирует ID", async () => {
  source.products[0].availability = "OUT_OF_STOCK";
  source.products[0].price = 500;
  expect(await catalog.getProductsForCart(["a", "a", "missing"])).toEqual([
    expect.objectContaining({
      id: "a",
      price: 500,
      availability: "OUT_OF_STOCK",
    }),
  ]);
  expect(await catalog.getProductBySlug("removed")).toBeNull();
});
it("возвращает 500 при сбое серверного слоя без внутренних деталей", async () => {
  vi.spyOn(catalog, "getProductsForCart").mockRejectedValueOnce(
    new Error(
      "SQL connection failed; password=internal-secret; /private/server.ts:42",
    ),
  );
  const response = await POST(request([{ productId: "a", quantity: 1 }]));
  expect(response.status).toBe(500);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({
    success: false,
    error: {
      code: "CART_CHECK_FAILED",
      message: "Не удалось проверить корзину. Попробуйте ещё раз.",
    },
  });
});
