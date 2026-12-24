import { expect, it } from "vitest";
import { productSlug } from "@/lib/slug";
import {
  adminPriceSchema,
  adminProductSchema,
  productFieldErrors,
} from "@/lib/validation/admin-product";

it.each([
  ["Часы Київ — Ёж", "chasy-kiyiv-yozh"],
  ["  SEIKO / 5 Sports  ", "seiko-5-sports"],
  ["Édition spéciale", "edition-speciale"],
  ["💚!!!", "product"],
])("транслитерация %s", (name, expected) =>
  expect(productSlug(name)).toBe(expected),
);

it.each([
  "0",
  "0.00",
  "-1",
  "1.234",
  "1e3",
  "Infinity",
  "NaN",
  "10000000000",
  "",
  "1 000",
])("отклоняет цену %s без округления", (value) =>
  expect(adminPriceSchema.safeParse(value).success).toBe(false),
);
it("сохраняет десятичную цену строкой", () => {
  expect(adminPriceSchema.parse("9999999999,99")).toBe("9999999999.99");
  expect(adminPriceSchema.parse("0.01")).toBe("0.01");
});
const data = {
  name: "Товар",
  brandId: "b1",
  categoryId: "c1",
  price: "10",
  availability: "IN_STOCK",
  description: "",
  photos: [],
  characteristics: [],
};
it("отбрасывает пустые характеристики и указывает ошибку неполной пары у поля", () => {
  expect(
    adminProductSchema.parse({
      ...data,
      characteristics: [{ name: " ", value: "" }],
    }).characteristics,
  ).toEqual([]);
  const result = adminProductSchema.safeParse({
    ...data,
    characteristics: [{ name: "Материал", value: "" }],
  });
  expect(result.success).toBe(false);
  if (!result.success)
    expect(productFieldErrors(result.error)).toHaveProperty(
      "characteristics.0.value",
    );
});
it("не принимает клиентский slug, URL, повторные фото и невалидное наличие", () => {
  for (const input of [
    { ...data, slug: "override" },
    { ...data, availability: "invalid" },
    { ...data, photos: [{ kind: "new", path: "https://evil.test/file.png" }] },
    {
      ...data,
      photos: [
        { kind: "existing", id: "same" },
        { kind: "existing", id: "same" },
      ],
    },
  ])
    expect(adminProductSchema.safeParse(input).success).toBe(false);
});
