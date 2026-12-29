"use server";

import {
  imageErrorMessages,
  type ImageActionResult,
  type SignedImageUpload,
  type VerifiedImage,
} from "@/lib/validation/storage";
import { requireAdmin } from "@/server/auth/guard";
import {
  deleteUnattachedImage,
  verifyUnattachedImage,
} from "@/server/catalog/product-images";
import {
  createProductImageUpload,
  createShopImageUpload,
  ImageStorageError,
} from "@/server/integrations/storage";

function failure(error: unknown): ImageActionResult<never> {
  const code =
    error instanceof ImageStorageError ? error.code : "STORAGE_UNAVAILABLE";
  return { success: false, error: { code, message: imageErrorMessages[code] } };
}

export async function createShopImageUploadAction(
  input: unknown,
): Promise<ImageActionResult<SignedImageUpload>> {
  await requireAdmin("mutation");
  try {
    return { success: true, data: await createShopImageUpload(input) };
  } catch (error) {
    return failure(error);
  }
}

export async function createImageUploadAction(
  input: unknown,
): Promise<ImageActionResult<SignedImageUpload>> {
  await requireAdmin("mutation");
  try {
    return { success: true, data: await createProductImageUpload(input) };
  } catch (error) {
    return failure(error);
  }
}

export async function verifyImageUploadAction(
  path: unknown,
): Promise<ImageActionResult<VerifiedImage>> {
  await requireAdmin("mutation");
  try {
    return { success: true, data: await verifyUnattachedImage(path) };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteImageAction(
  path: unknown,
): Promise<ImageActionResult<null>> {
  await requireAdmin("mutation");
  try {
    await deleteUnattachedImage(path);
    return { success: true, data: null };
  } catch (error) {
    return failure(error);
  }
}
