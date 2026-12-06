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
  return {
    brand: first(params.brand),
    category: first(params.category),
    sort: sort === "price_asc" || sort === "price_desc" ? sort : "default",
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
  if (value === undefined) params.delete(key);
  else params.set(key, value);
  const search = params.toString();
  return search ? `/catalog?${search}` : "/catalog";
}
