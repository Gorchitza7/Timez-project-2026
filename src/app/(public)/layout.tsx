import type { ReactNode } from "react";
import { connection } from "next/server";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { CartProvider } from "@/components/cart/CartProvider";
import { CartButton } from "@/components/cart/CartButton";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import { listCategories, getMenuProducts } from "@/server/catalog/products";
import { getPublicShopInfo } from "@/server/shop/public-shop-info";

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Витрина читает актуальную БД при запросе, а не фиксирует данные при сборке.
  await connection();
  const [products, brands, categories, shopInfo] = await Promise.all([
    getMenuProducts(),
    getBrandsWithCounts(),
    listCategories(),
    getPublicShopInfo(),
  ]);
  return (
    <CartProvider>
      <div className="flex min-h-screen flex-col">
        <Header
          popularProducts={products}
          brands={brands}
          categories={categories}
          cartSlot={<CartButton />}
        />
        <div className="flex-1">{children}</div>
        <Footer
          brands={brands}
          categories={categories}
          contacts={shopInfo.contacts}
        />
        <CartDrawer />
      </div>
    </CartProvider>
  );
}
