import "server-only";
import type { BrandWithCount } from "@/lib/validation/product";
import { getDb } from "@/server/db";
import { brandSelect, brandOrder, orderReferences } from "./references";

export async function getBrandsWithCounts(): Promise<BrandWithCount[]> {
  const rows = await getDb().brand.findMany({
    where: { showOnBrandsPage: true },
    select: {
      ...brandSelect,
      _count: {
        select: {
          products: {
            where: {
              deletedAt: null,
              availability: { in: ["IN_STOCK", "ON_ORDER"] },
            },
          },
        },
      },
    },
  });
  return orderReferences(rows, brandOrder).map(({ _count, ...brand }) => ({
    ...brand,
    availableProductCount: _count.products,
  }));
}
