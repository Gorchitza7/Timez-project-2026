import { expect, it, vi } from "vitest";
import { catalogCanonical, metadataDescription } from "@/lib/seo";
import { parseCatalogParams } from "@/lib/catalog";
import { getSiteUrl } from "@/server/env";

it.each([
  [{}, 1, "/catalog"],
  [{ page: "1", sort: "price_desc", utm_source: "test" }, 1, "/catalog"],
  [
    { brand: "new-brand", category: "sport", page: "2", sort: "price_asc" },
    2,
    "/catalog?brand=new-brand&category=sport&page=2",
  ],
  [
    { brand: ["first", "second"], page: ["3", "4"] },
    3,
    "/catalog?brand=first&page=3",
  ],
  [
    { brand: "a&b", category: "new category" },
    1,
    "/catalog?brand=a%26b&category=new+category",
  ],
  [{ page: "999" }, 2, "/catalog?page=2"],
  [{ page: "-1" }, 1, "/catalog"],
] as const)("canonical %j, страница %s", (params, page, expected) => {
  const mutable = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? [...value] : value,
    ]),
  );
  expect(catalogCanonical(parseCatalogParams(mutable), page)).toBe(expected);
});

it("описание сохраняет актуальный текст, сворачивает пробелы и ограничивает длину", () => {
  expect(metadataDescription("  Новый\nмагазин\tчасов  ")).toBe(
    "Новый магазин часов",
  );
  expect(metadataDescription(" ")).toBe("");
  const long = metadataDescription("Новый ассортимент. ".repeat(30));
  expect(long.length).toBeLessThanOrEqual(180);
  expect(long).toMatch(/^Новый ассортимент\..*…$/);
});

it.each([
  "https://shop.example.test",
  "https://shop.example.test/",
  "http://localhost:3100",
])("принимает origin %s", (value) => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
  expect(getSiteUrl().href).toBe(new URL(value).href);
});

it.each([
  undefined,
  "",
  "shop.example.test",
  "ftp://shop.example.test",
  "https://shop.example.test/catalog",
  "https://shop.example.test/?a=1",
  "https://shop.example.test/#a",
  "https://user:synthetic@shop.example.test",
])("отклоняет неверный origin без раскрытия значения: %s", (value) => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
  expect(() => getSiteUrl()).toThrow(
    "Некорректная переменная окружения: NEXT_PUBLIC_SITE_URL",
  );
});
