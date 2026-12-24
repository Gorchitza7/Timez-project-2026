"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/guard";
import {
  cancelProductImages,
  changeManagedAvailability,
  deleteManagedProduct,
  saveManagedProduct,
} from "@/server/catalog/manage-products";
import type { ProductActionResult } from "@/lib/validation/admin-product";

function refreshProducts(result: ProductActionResult) {
  if (result.success) {
    revalidatePath("/manage-store", "layout");
    revalidatePath("/(public)", "layout");
  }
  return result;
}

export async function saveProductAction(
  id: unknown,
  input: unknown,
): Promise<ProductActionResult> {
  await requireAdmin("mutation");
  return refreshProducts(await saveManagedProduct(id, input));
}

export async function changeAvailabilityAction(
  input: unknown,
): Promise<ProductActionResult> {
  await requireAdmin("mutation");
  return refreshProducts(await changeManagedAvailability(input));
}

export async function deleteProductAction(
  id: unknown,
): Promise<ProductActionResult> {
  await requireAdmin("mutation");
  return refreshProducts(await deleteManagedProduct(id));
}

export async function cancelProductImagesAction(input: unknown) {
  await requireAdmin("mutation");
  return cancelProductImages(input);
}
