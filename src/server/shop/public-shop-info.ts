import "server-only";
import { unstable_cache } from "next/cache";
import { getShopInfo } from "./shop-info";
import { getProductImageUrl } from "@/server/integrations/storage";

// Не требует включения Cache Components или изменения глобальной конфигурации.
const readPublicShopInfo = unstable_cache(getShopInfo, ["public-shop-info"], {
  tags: ["shop-info"],
});
export async function getPublicShopInfo() {
  const info = await readPublicShopInfo();
  return { ...info, images: info.images.map(getProductImageUrl) };
}
