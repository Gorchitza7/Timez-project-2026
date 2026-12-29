import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/server/env";
import { getSitemapProducts } from "@/server/catalog/sitemap";

// Metadata routes кешируются по умолчанию; каталог MVP читается на запрос.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const products = await getSitemapProducts();
  return [
    ...["/", "/catalog", "/brands", "/about"].map((path) => ({
      url: new URL(path, base).href,
    })),
    ...products.map((product) => ({
      url: new URL(`/product/${encodeURIComponent(product.slug)}`, base).href,
      lastModified: product.updatedAt,
    })),
  ];
}
