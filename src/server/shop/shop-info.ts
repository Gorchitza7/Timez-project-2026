import "server-only";
import { shopInfoSchema, type ShopInfo } from "@/lib/validation/shop-info";
import { getDb } from "@/server/db";

export async function getShopInfo(): Promise<ShopInfo> {
  const info = await getDb().shopInfo.findUnique({
    where: { id: 1 },
    select: { title: true, text: true, images: true, contacts: true },
  });
  if (!info) throw new Error("Информация о магазине не заполнена.");
  return shopInfoSchema.parse(info);
}
