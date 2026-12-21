import { expect, it } from "vitest";
import {
  catalogDataSchema,
  listProductsOptionsSchema,
  productDataSchema,
} from "@/lib/validation/product";
import { product } from "../../support/fixtures";

function catalog() {
  return {
    products: [product()],
    brands: [
      { slug: "casio", name: "Casio", imagePath: null, showOnBrandsPage: true },
    ],
    categories: [{ slug: "digital", name: "Электронные" }],
  };
}
it("принимает товар с проверяемыми связями", () =>
  expect(catalogDataSchema.safeParse(catalog()).success).toBe(true));
it.each([
  { price: -1 },
  { price: Infinity },
  { slug: "Bad slug" },
  { availability: "UNKNOWN" },
  { photos: [{ path: "", position: 0 }] },
  { characteristics: [{ name: "", value: "value" }] },
  { extra: true },
])("отклоняет невалидные поля товара %#", (overrides) => {
  expect(
    productDataSchema.safeParse({ ...product(), ...overrides }).success,
  ).toBe(false);
});
it.each(["id", "slug"] as const)("отклоняет повтор %s товара", (key) => {
  const data = catalog();
  data.products.push(product("b", { [key]: data.products[0][key] }));
  expect(catalogDataSchema.safeParse(data).success).toBe(false);
});
it.each(["brands", "categories"] as const)(
  "отклоняет повтор slug в %s",
  (key) => {
    const data = catalog();
    const duplicated = { ...data, [key]: [...data[key], data[key][0]] };
    expect(catalogDataSchema.safeParse(duplicated).success).toBe(false);
  },
);
it.each(["brandSlug", "categorySlug"] as const)(
  "отклоняет неизвестную связь %s",
  (key) => {
    const data = catalog();
    data.products[0][key] = "missing";
    expect(catalogDataSchema.safeParse(data).success).toBe(false);
  },
);
it.each([
  { sort: "invalid" },
  { brand: [] },
  { category: 12 },
  { extra: true },
])("отклоняет неверные опции каталога %#", (value) =>
  expect(listProductsOptionsSchema.safeParse(value).success).toBe(false),
);

it.each([0, -1, 1.5, "2", Infinity, Number.MAX_SAFE_INTEGER + 1])(
  "отклоняет неверный номер страницы %s",
  (page) => {
    expect(listProductsOptionsSchema.safeParse({ page }).success).toBe(false);
  },
);
it("принимает целочисленный номер страницы", () => {
  expect(listProductsOptionsSchema.parse({ page: 2 })).toEqual({ page: 2 });
});
