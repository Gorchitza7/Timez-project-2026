import type { BrandCardProps } from "./BrandCard";
import type { BrandWithCount } from "@/lib/validation/product";

// Временное оформление из Pixso, общее для /brands и /about.
export const brandPresentation = [
  {
    slug: "timex",
    eyebrow: "США · Основан в 1854",
    description:
      "Американское часовое наследие, механическая надёжность и архитектурная точность корпусов.",
    imageSrc: "/images/temp/brands/timex.png",
    imageAlt: "Часы Timex",
    gradientVariant: 1,
  },
  {
    slug: "casio",
    eyebrow: "Япония · Основан в 1946",
    description:
      "Абсолютная точность, ударопрочная инженерия G-Shock и стальные хронографы.",
    imageSrc: "/images/temp/brands/casio.png",
    imageAlt: "Часы Casio",
    gradientVariant: 2,
  },
  {
    slug: "seiko",
    eyebrow: "Япония · Основан в 1881",
    description:
      "Мануфактурные автоматические калибры, дайверские инструменты Prospex и классика Presage.",
    imageSrc: "/images/temp/brands/seiko.png",
    imageAlt: "Часы Seiko",
    gradientVariant: 3,
  },
  {
    slug: "orient",
    eyebrow: "Япония · Основан в 1950",
    description:
      "Классическое японское часовое искусство с собственными автоматическими механизмами.",
    imageSrc: "/images/temp/brands/orient.png",
    imageAlt: "Часы Orient",
    gradientVariant: 4,
  },
] satisfies (Pick<
  BrandCardProps,
  "eyebrow" | "description" | "imageSrc" | "imageAlt" | "gradientVariant"
> & { slug: string })[];

export function orderBrands(
  brands: readonly BrandWithCount[],
): BrandWithCount[] {
  const order: readonly string[] = brandPresentation.map((item) => item.slug);
  const rank = (slug: string) =>
    order.includes(slug) ? order.indexOf(slug) : order.length;
  return [...brands].sort((a, b) => rank(a.slug) - rank(b.slug));
}
