"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/server/auth/guard";
import { cancelShopImages, saveShopInfo } from "@/server/shop/manage-shop";
export async function saveShopInfoAction(input: unknown) {
  await requireAdmin("mutation");
  const result = await saveShopInfo(input);
  if (result.success) {
    updateTag("shop-info");
    revalidatePath("/(public)", "layout");
    revalidatePath("/manage-store/about");
  }
  return result;
}
export async function cancelShopImagesAction(input: unknown) {
  await requireAdmin("mutation");
  return cancelShopImages(input);
}
