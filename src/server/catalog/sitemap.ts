import "server-only";
import { getDb } from "@/server/db";

export async function getSitemapProducts(): Promise<
  { slug: string; updatedAt: Date }[]
> {
  return getDb().product.findMany({
    where: { deletedAt: null },
    select: { slug: true, updatedAt: true },
    orderBy: { slug: "asc" },
  });
}
