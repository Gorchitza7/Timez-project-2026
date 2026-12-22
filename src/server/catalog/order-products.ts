import "server-only";
import type { Prisma } from "@/server/generated/prisma/client";

/** Цены остаются Decimal; чтение входит в транзакцию оформления. */
export function getProductsForOrder(
  tx: Prisma.TransactionClient,
  ids: string[],
) {
  return tx.product.findMany({
    where: { id: { in: ids }, deletedAt: null },
    select: {
      id: true,
      name: true,
      price: true,
      availability: true,
      brand: { select: { name: true } },
    },
  });
}
