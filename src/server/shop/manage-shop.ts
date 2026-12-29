import "server-only";
import { z } from "zod";
import {
  adminShopSchema,
  shopFieldErrors,
  type ManagedShopInfo,
  type ShopActionResult,
} from "@/lib/validation/admin-shop";
import { shopImagePathSchema } from "@/lib/validation/storage";
import { getDb } from "@/server/db";
import {
  assertImagesUnattached,
  cleanupDetachedImages,
  cleanupNewImages,
  lockImagePaths,
} from "@/server/catalog/product-images";
import {
  getProductImageUrl,
  ImageStorageError,
  verifyUploadedImage,
} from "@/server/integrations/storage";
import { getShopInfo } from "./shop-info";

export async function getManagedShopInfo(): Promise<ManagedShopInfo> {
  const info = await getShopInfo();
  return {
    ...info,
    images: info.images.map((path) => ({
      path,
      url: getProductImageUrl(path),
    })),
  };
}
const newImagesSchema = z.object({ images: z.array(z.unknown()).max(20) });
function newPaths(input: unknown): string[] {
  const parsed = newImagesSchema.safeParse(input);
  if (!parsed.success) return [];
  return [
    ...new Set(
      parsed.data.images.flatMap((image) => {
        const value = z
          .object({ kind: z.literal("new"), path: shopImagePathSchema })
          .safeParse(image);
        return value.success ? [value.data.path] : [];
      }),
    ),
  ];
}
export async function saveShopInfo(input: unknown): Promise<ShopActionResult> {
  const paths = newPaths(input);
  const parsed = adminShopSchema.safeParse(input);
  let message =
    "Не удалось сохранить информацию о магазине. Попробуйте ещё раз.";
  if (!parsed.success) message = "Проверьте поля формы.";
  else {
    try {
      await assertImagesUnattached(getDb(), paths);
      for (const path of paths)
        await verifyUploadedImage(path, { cleanupOnFailure: false });
      const removed = await getDb().$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM public."ShopInfo" WHERE "id" = 1 FOR UPDATE`;
          const current = await tx.shopInfo.findUnique({
            where: { id: 1 },
            select: { images: true },
          });
          if (!current) throw new Error("Missing ShopInfo");
          const data = parsed.data;
          if (
            data.images.some(
              (image) =>
                image.kind === "existing" &&
                !current.images.includes(image.path),
            )
          ) {
            throw new ImageStorageError("INVALID_PATH");
          }
          await lockImagePaths(tx, paths);
          await assertImagesUnattached(tx, paths);
          const images = data.images.map((image) => image.path);
          await tx.shopInfo.update({
            where: { id: 1 },
            data: {
              title: data.title,
              text: data.text,
              contacts: data.contacts,
              images,
            },
            select: { id: true },
          });
          return current.images.filter((path) => !images.includes(path));
        },
        { isolationLevel: "ReadCommitted", maxWait: 10_000, timeout: 5_000 },
      );
      return {
        success: true,
        data: { cleanupFailed: await cleanupDetachedImages(removed) },
      };
    } catch (error) {
      if (error instanceof ImageStorageError) message = error.message;
    }
  }
  const cleanupFailed = await cleanupNewImages(paths);
  return {
    success: false,
    error: {
      message,
      ...(!parsed.success ? { fields: shopFieldErrors(parsed.error) } : {}),
      cleanupFailed,
      discardedPaths: paths.filter((path) => !cleanupFailed.includes(path)),
    },
  };
}
export async function cancelShopImages(
  input: unknown,
): Promise<ShopActionResult> {
  const parsed = z.array(shopImagePathSchema).max(20).safeParse(input);
  if (!parsed.success)
    return {
      success: false,
      error: { message: "Некорректный список изображений." },
    };
  return {
    success: true,
    data: { cleanupFailed: await cleanupNewImages(parsed.data) },
  };
}
