import { describe, expect, it } from "vitest";
import {
  catalogFilterHref,
  catalogPageHref,
  catalogPageRedirect,
  catalogPageNumbers,
  catalogQuery,
  parseCatalogParams,
} from "@/lib/catalog";

describe("параметры каталога — ТЗ §4.3", () => {
  it("по умолчанию не ограничивает бренд и категорию", () => {
    expect(parseCatalogParams({})).toEqual({
      brand: undefined,
      category: undefined,
      sort: "default",
      page: 1,
    });
  });
  it.each(["price_asc", "price_desc", "default"])(
    "разбирает сортировку %s",
    (sort) => {
      expect(
        parseCatalogParams({ brand: "casio", category: "digital", sort }),
      ).toEqual({ brand: "casio", category: "digital", sort, page: 1 });
    },
  );
  it("использует первое значение повторяющихся параметров", () => {
    expect(
      parseCatalogParams({
        brand: ["casio", "timex"],
        category: ["digital", "sport"],
        sort: ["price_desc", "price_asc"],
      }),
    ).toEqual({
      brand: "casio",
      category: "digital",
      sort: "price_desc",
      page: 1,
    });
  });
  it.each(["unknown", "", undefined])(
    "неизвестная сортировка %s возвращает порядок по умолчанию",
    (sort) => {
      expect(parseCatalogParams({ sort }).sort).toBe("default");
    },
  );
  it("кодирует значения и сохраняет повторяющиеся параметры", () => {
    const query = new URLSearchParams(
      catalogQuery({ q: "a & б", tag: ["one", "two"], omitted: undefined }),
    );
    expect(query.get("q")).toBe("a & б");
    expect(query.getAll("tag")).toEqual(["one", "two"]);
    expect(query.has("omitted")).toBe(false);
  });
  it("смена бренда сохраняет категорию и сортировку", () => {
    const url = new URL(
      catalogFilterHref(
        "brand=casio&category=sport&sort=price_desc",
        "brand",
        "timex",
      ),
      "https://example.test",
    );
    expect(url.pathname).toBe("/catalog");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      brand: "timex",
      category: "sport",
      sort: "price_desc",
    });
  });
  it("сброс категории сохраняет бренд, а сброс последнего фильтра убирает ?", () => {
    expect(catalogFilterHref("brand=casio&category=sport", "category")).toBe(
      "/catalog?brand=casio",
    );
    expect(catalogFilterHref("brand=casio", "brand")).toBe("/catalog");
  });
});

it.each(["0", "-1", "1.5", "2x", "1e2", "", "9007199254740992"])(
  "некорректная страница %s становится первой",
  (page) => {
    expect(parseCatalogParams({ page }).page).toBe(1);
    expect(catalogPageRedirect({ page, brand: "casio" }, 1)).toBe(
      "/catalog?brand=casio",
    );
  },
);
it("разбирает страницу и канонизирует повторяющиеся значения", () => {
  expect(parseCatalogParams({ page: ["2", "3"] }).page).toBe(2);
  expect(catalogPageRedirect({ page: ["2", "3"] }, 2)).toBe("/catalog?page=2");
  expect(catalogPageRedirect({ page: "02" }, 2)).toBe("/catalog?page=2");
  expect(catalogPageRedirect({ page: "2" }, 2)).toBeNull();
  expect(catalogPageRedirect({}, 1)).toBeNull();
  expect(catalogPageRedirect({ page: "1" }, 1)).toBe("/catalog");
  expect(catalogPageRedirect({ page: "999", sort: "price_desc" }, 3)).toBe(
    "/catalog?page=3&sort=price_desc",
  );
});
it("страницы сохраняют фильтры и сортировку, первая убирает page", () => {
  const query = "brand=casio&category=sport&sort=price_desc&page=2";
  expect(catalogPageHref(query, 3)).toBe(
    "/catalog?brand=casio&category=sport&sort=price_desc&page=3",
  );
  expect(catalogPageHref(query, 1)).toBe(
    "/catalog?brand=casio&category=sport&sort=price_desc",
  );
  expect(catalogFilterHref(query, "brand", "timex")).toBe(
    "/catalog?brand=timex&category=sport&sort=price_desc",
  );
  expect(catalogFilterHref("category=sport&page=2", "category")).toBe(
    "/catalog",
  );
});
it("числа страниц ограничены краями и соседями, разрыв обозначается многоточием", () => {
  expect(catalogPageNumbers(1, 2)).toEqual([1, 2]);
  expect(catalogPageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]);
  expect(catalogPageNumbers(50, 100)).toEqual([
    1,
    "ellipsis",
    49,
    50,
    51,
    "ellipsis",
    100,
  ]);
});
