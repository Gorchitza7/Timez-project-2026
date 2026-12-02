import "server-only";
import shopInfoData from "../../../prisma/data/shop-info.json";
import { shopInfoSchema, type ShopInfo } from "@/lib/validation/shop-info";

export async function getShopInfo(): Promise<ShopInfo> {
  return shopInfoSchema.parse(shopInfoData);
}
