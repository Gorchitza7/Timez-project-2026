import { expect, it, vi } from "vitest";
import { adminShopSchema } from "@/lib/validation/admin-shop";
import {
  orderStatusChangeSchema,
  parseOrderParams,
  orderPageHref,
  orderNumber,
} from "@/lib/validation/admin-order";
import {
  storedImagePathSchema,
  shopImagePathSchema,
  productImagePathSchema,
} from "@/lib/validation/storage";
const path = "shop/00000000-0000-4000-8000-000000000001.png";
const base = {
  title: "TIMEZ",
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
it("валидирует поля магазина, пустые необязательные контакты и trim", () => {
  expect(adminShopSchema.parse({ ...base, title: " TIMEZ " }).title).toBe(
    "TIMEZ",
  );
  expect(
    adminShopSchema.safeParse({
      ...base,
      images: [
        { kind: "new", path },
        { kind: "existing", path: "/images/temp/shop.png" },
      ],
    }).success,
  ).toBe(true);
});
it.each([
  { title: "  " },
  { title: "x".repeat(201) },
  { text: "x".repeat(20001) },
  { id: 2 },
  { contacts: { ...base.contacts, email: "broken" } },
  { contacts: { ...base.contacts, telegram: "javascript:alert(1)" } },
  { contacts: { ...base.contacts, instagram: "data:text/html,hello" } },
  { contacts: { ...base.contacts, phone: "<script>" } },
  { images: [{ kind: "new", path: "/images/fake.png" }] },
  { images: [{ kind: "existing", path: "/images/../private.png" }] },
  {
    images: [
      { kind: "new", path },
      { kind: "new", path },
    ],
  },
  { images: Array.from({ length: 21 }, () => ({ kind: "new", path })) },
])("отклоняет неверную форму магазина %#", (value) =>
  expect(adminShopSchema.safeParse({ ...base, ...value }).success).toBe(false),
);
it.each(["products", "shop"])("принимает канонический путь %s", (folder) => {
  const value = path.replace("shop", folder);
  expect(storedImagePathSchema.safeParse(value).success).toBe(true);
  expect(shopImagePathSchema.safeParse(value).success).toBe(folder === "shop");
  expect(productImagePathSchema.safeParse(value).success).toBe(
    folder === "products",
  );
});
it.each([
  "/images/shop.png",
  "shop/file.png",
  "shop/../products/file.png",
  `https://example.test/${path}`,
  `${path}?q=1`,
  `${path}\n`,
  path.replace("shop/", "shop/sub/"),
  path.replace(".png", ".svg"),
  path.replace("shop/", "other/"),
])("отклоняет произвольный путь %s", (value) =>
  expect(storedImagePathSchema.safeParse(value).success).toBe(false),
);
it("параметры списка: фильтр, страница, сброс страницы и сохранение фильтра", () => {
  expect(parseOrderParams({ status: "NEW", page: "2" })).toEqual({
    status: "NEW",
    page: 2,
  });
  for (const page of [
    "-1",
    "0",
    "1.5",
    "1e2",
    "99999999999999999999",
    ["2", "3"],
  ])
    expect(parseOrderParams({ page }).page).toBe(1);
  expect(
    parseOrderParams({ status: ["NEW", "COMPLETED"] }).status,
  ).toBeUndefined();
  expect(orderPageHref(2, "NEW")).toBe(
    "/manage-store/orders?status=NEW&page=2",
  );
  expect(orderPageHref(1, "COMPLETED")).toBe(
    "/manage-store/orders?status=COMPLETED",
  );
  expect(orderNumber(12)).toBe("№0012");
});
it.each([
  { id: 0, status: "NEW" },
  { id: 1, status: "UNKNOWN" },
  { id: 1, status: "NEW", total: "0" },
  { id: "1", status: "NEW" },
])("отклоняет подмену данных заявки %#", (input) =>
  expect(orderStatusChangeSchema.safeParse(input).success).toBe(false),
);
it("remotePatterns разрешает оба префикса только в заданном бакете", async () => {
  vi.stubEnv("SUPABASE_URL", "https://storage.example.test");
  vi.stubEnv("SUPABASE_STORAGE_BUCKET", "timez-media");
  vi.resetModules();
  const { default: config } = await import("../../next.config");
  const patterns = config.images?.remotePatterns;
  expect(patterns).toHaveLength(2);
  expect(patterns?.map((pattern) => pattern.pathname)).toEqual([
    "/storage/v1/object/public/timez-media/products/**",
    "/storage/v1/object/public/timez-media/shop/**",
  ]);
  expect(
    patterns?.every((pattern) => pattern.hostname === "storage.example.test"),
  ).toBe(true);
});
