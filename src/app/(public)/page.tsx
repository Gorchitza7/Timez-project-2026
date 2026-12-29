import type { Metadata } from "next";
import { CatalogCallout } from "@/components/home/CatalogCallout";
import { PopularProducts } from "@/components/home/PopularProducts";
import {
  getPopularProducts,
  getAvailableCategoryCount,
} from "@/server/catalog/products";
import { Banner } from "@/components/home/Banner";
import { Hero } from "@/components/home/Hero";
import { QuoteBlock } from "@/components/home/QuoteBlock";
import { ShowcaseSplit } from "@/components/home/ShowcaseSplit";
import { getBrandsWithCounts } from "@/server/catalog/brands";
import { metadataDescription } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const brands = await getBrandsWithCounts();
  const title = "TIMEZ — часовой бутик";
  const description = metadataDescription(
    `Часы и аксессуары в TIMEZ. ${brands.length ? `Бренды: ${brands.map((brand) => brand.name).join(", ")}. ` : ""}Актуальные цены в гривнах, наличие и оформление заявки.`,
  );
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: "TIMEZ",
      locale: "ru_UA",
      title,
      description,
      url: "/",
      images: [{ url: images.hero.src, alt: images.hero.alt }],
    },
  };
}

// Временные исходники Pixso: заменить вместе с alt перед публикацией (PLAN, п. 25).
// Исходники сохраняются; next/image подбирает размер и формат ответа.
const images = {
  hero: {
    src: "/images/temp/hero-watch.png",
    alt: "Часы Timex на металлическом браслете",
  },
  timex: {
    src: "/images/temp/showcase-timex.png",
    alt: "Часы Timex с круглым циферблатом",
  },
  casio: {
    src: "/images/temp/showcase-casio.png",
    alt: "Цифровые часы Casio золотистого цвета",
  },
};

export default async function HomePage() {
  const [products, availableModelCount] = await Promise.all([
    getPopularProducts(),
    getAvailableCategoryCount(),
  ]);
  return (
    <main>
      <Hero
        eyebrow="Часовой бутик TIMEZ"
        title="Время в вашем стиле"
        description="Часы Casio, Timex, Orient и Seiko. Откройте разные подходы к форме, деталям и отображению времени."
        image={images.hero}
        primaryAction={{ href: "/catalog", label: "В каталог" }}
        secondaryAction={{ href: "/brands", label: "Смотреть бренды" }}
      />
      <QuoteBlock
        text="Характер часов складывается из деталей: линий корпуса, ритма меток и движения стрелок. Вместе они задают свой взгляд на время."
        caption="TIMEZ — внимание к деталям"
      />
      <ShowcaseSplit
        items={[
          {
            eyebrow: "Timex · Часы",
            caption: "Подборка бренда",
            title: "Ритм деталей",
            description:
              "Линии корпуса, метки и стрелки — найдите свой Timex в каталоге.",
            href: "/catalog?brand=timex",
            image: images.timex,
          },
          {
            eyebrow: "Casio · Цифровые",
            caption: "Цифровая индикация",
            title: "Время в цифрах",
            description:
              "Лаконичный дисплей и выразительная форма. Откройте цифровые модели Casio.",
            href: "/catalog?brand=casio&category=digital",
            image: images.casio,
          },
        ]}
      />
      <Banner
        eyebrow="Casio · Timex · Seiko · Orient"
        title="Искусство быть собой"
        description="Разные часовые традиции и взгляды на дизайн — в одном каталоге TIMEZ."
      />
      <PopularProducts products={products} />
      <CatalogCallout availableModelCount={availableModelCount} />
    </main>
  );
}
