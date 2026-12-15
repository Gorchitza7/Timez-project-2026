import { describe, expect, it } from "vitest";
import {
  catalogFilterHref,
  catalogQuery,
  parseCatalogParams,
} from "@/lib/catalog";

describe("параметры каталога — ТЗ §4.3", () => {
  it("по умолчанию не ограничивает бренд и категорию", () => {
    expect(parseCatalogParams({})).toEqual({
      brand: undefined,
      category: undefined,
      sort: "default",
    });
  });
  it.each(["price_asc", "price_desc", "default"])(
    "разбирает сортировку %s",
    (sort) => {
      expect(
        parseCatalogParams({ brand: "casio", category: "digital", sort }),
      ).toEqual({ brand: "casio", category: "digital", sort });
    },
  );
  it("использует первое значение повторяющихся параметров", () => {
    expect(
      parseCatalogParams({
        brand: ["casio", "timex"],
        category: ["digital", "sport"],
        sort: ["price_desc", "price_asc"],
      }),
    ).toEqual({ brand: "casio", category: "digital", sort: "price_desc" });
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
