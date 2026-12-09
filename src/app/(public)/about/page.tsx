import type { Metadata } from "next";
import { AboutContent } from "@/components/about/AboutContent";
import { AboutBanner } from "@/components/about/AboutBanner";
import { AboutBrands } from "@/components/about/AboutBrands";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import { getShopInfo } from "@/server/shop/shop-info";

export const metadata: Metadata = {
  title: "О нас",
  description:
    "О магазине TIMEZ: наручные часы и аксессуары, помощь в выборе и контакты магазина.",
};

export default async function AboutPage() {
  const [shopInfo, brands] = await Promise.all([
    getShopInfo(),
    getBrandsWithCounts(),
  ]);
  return (
    <main className="bg-white pt-16 text-noir sm:pt-20">
      <AboutBanner image={shopInfo.images[0]} />
      <AboutContent
        contacts={shopInfo.contacts}
        title={shopInfo.title}
        text={shopInfo.text}
      />
      <AboutBrands brands={brands} />
    </main>
  );
}
