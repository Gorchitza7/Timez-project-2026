import type { ListProductsOptions } from "./validation/product";

export type CatalogSearchParams = Record<string, string | string[] | undefined>;
export type CatalogSort = NonNullable<ListProductsOptions["sort"]>;
export interface CatalogFilterOption {
  slug: string;
  name: string;
  count: number;
}

export function parseCatalogParams(
  params: CatalogSearchParams,
): ListProductsOptions {
  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const sort = first(params.sort);
  const rawPage = first(params.page);
  const page = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  return {
    brand: first(params.brand),
    category: first(params.category),
    sort: sort === "price_asc" || sort === "price_desc" ? sort : "default",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function catalogQuery(params: CatalogSearchParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
    else if (value !== undefined) query.set(key, value);
  }
  return query.toString();
}

export function catalogFilterHref(
  query: string,
  key: "brand" | "category",
  value?: string,
): string {
  const params = new URLSearchParams(query);
  params.delete("page");
  if (value === undefined) params.delete(key);
  else params.set(key, value);
  const search = params.toString();
  return search ? `/catalog?${search}` : "/catalog";
}

export function catalogPageHref(query: string, page: number): string {
  const params = new URLSearchParams(query);
  if (page === 1) params.delete("page");
  else params.set("page", String(page));
  const search = params.toString();
  return search ? `/catalog?${search}` : "/catalog";
}

/** Канонический адрес: page=1 отсутствует, повторные/неверные значения убраны. */
export function catalogPageRedirect(
  params: CatalogSearchParams,
  page: number,
): string | null {
  const expected = page === 1 ? undefined : String(page);
  return params.page === expected
    ? null
    : catalogPageHref(catalogQuery(params), page);
}

export function catalogPageNumbers(page: number, totalPages: number) {
  const pages = new Set([1, totalPages]);
  for (
    let value = Math.max(1, page - 1);
    value <= Math.min(totalPages, page + 1);
    value++
  ) {
    pages.add(value);
  }
  const result: (number | "ellipsis")[] = [];
  for (const value of [...pages].sort((a, b) => a - b)) {
    const previous = result.at(-1);
    if (typeof previous === "number" && value - previous > 1) {
      if (value - previous === 2) result.push(previous + 1);
      else result.push("ellipsis");
    }
    result.push(value);
  }
  return result;
}
