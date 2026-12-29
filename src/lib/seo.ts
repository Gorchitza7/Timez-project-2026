import type { ListProductsOptions } from "./validation/product";

/** Только параметры, определяющие содержимое индексируемой страницы. */
export function catalogCanonical(
  options: ListProductsOptions,
  page: number,
): string {
  const query = new URLSearchParams();
  if (options.brand !== undefined) query.set("brand", options.brand);
  if (options.category !== undefined) query.set("category", options.category);
  if (page > 1) query.set("page", String(page));
  const search = query.toString();
  return search ? `/catalog?${search}` : "/catalog";
}

/** Описание из текущего контента без переносов и длинного хвоста. */
export function metadataDescription(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= 180) return normalized;
  return `${normalized.slice(0, 177).trimEnd()}…`;
}
