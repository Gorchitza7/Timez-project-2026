import "server-only";
import type { Prisma } from "@/server/generated/prisma/client";

export const brandSelect = {
  slug: true,
  name: true,
  imagePath: true,
  showOnBrandsPage: true,
} satisfies Prisma.BrandSelect;

export const categorySelect = {
  slug: true,
  name: true,
} satisfies Prisma.CategorySelect;

// Сохраняем порядок навигации до перехода на БД; новые значения идут по slug.
export const brandOrder = ["casio", "timex", "orient", "seiko", "timez"];
export const categoryOrder = [
  "digital",
  "sport",
  "classic",
  "automatic",
  "accessories",
];

export function orderReferences<T extends { slug: string }>(
  items: T[],
  order: readonly string[],
): T[] {
  const rank = (slug: string) => {
    const index = order.indexOf(slug);
    return index === -1 ? order.length : index;
  };
  return items.toSorted(
    (a, b) =>
      rank(a.slug) - rank(b.slug) ||
      (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0),
  );
}
