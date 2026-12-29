import type { Metadata } from "next";
import { AboutContent } from "@/components/about/AboutContent";
import { AboutBanner } from "@/components/about/AboutBanner";
import { AboutBrands } from "@/components/about/AboutBrands";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import { getPublicShopInfo } from "@/server/shop/public-shop-info";
import { metadataDescription } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getPublicShopInfo();
  return {
    title: "О магазине",
    description: metadataDescription(
      `О магазине TIMEZ. ${info.title}. ${info.text.trim() || "Информация и контакты магазина."}`,
    ),
    alternates: { canonical: "/about" },
  };
}

export default async function AboutPage() {
  const [shopInfo, brands] = await Promise.all([
    getPublicShopInfo(),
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
