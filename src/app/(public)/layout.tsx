import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { POPULAR_MODELS_LIMIT } from "@/lib/constants";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import { listCategories, listProducts } from "@/server/catalog/products";
import { getShopInfo } from "@/server/shop/shop-info";

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [products, brands, categories, shopInfo] = await Promise.all([
    listProducts(),
    getBrandsWithCounts(),
    listCategories(),
    getShopInfo(),
  ]);
  return (
    <div className="flex min-h-screen flex-col">
      <Header
        popularProducts={products.slice(0, POPULAR_MODELS_LIMIT)}
        brands={brands}
        categories={categories}
        cartSlot={null}
      />
      <div className="flex-1">{children}</div>
      <Footer
        brands={brands}
        categories={categories}
        contacts={shopInfo.contacts}
      />
    </div>
  );
}
