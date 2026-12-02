import type { ReactNode } from "react";
import { Header } from "@/components/layout/Header";
import { POPULAR_MODELS_LIMIT } from "@/lib/constants";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import { listCategories, listProducts } from "@/server/catalog/products";

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [products, brands, categories] = await Promise.all([
    listProducts(),
    getBrandsWithCounts(),
    listCategories(),
  ]);
  return (
    <>
      <Header
        popularProducts={products.slice(0, POPULAR_MODELS_LIMIT)}
        brands={brands}
        categories={categories}
        cartSlot={null}
      />
      {children}
    </>
  );
}
