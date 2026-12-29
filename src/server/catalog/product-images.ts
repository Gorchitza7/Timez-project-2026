import "server-only";
import { requireAdmin } from "@/server/auth/guard";
import { getDb } from "@/server/db";
import type { Prisma } from "@/server/generated/prisma/client";
import { storedImagePathSchema } from "@/lib/validation/storage";
import {
  cleanupProductImage,
  deleteProductImage,
  ImageStorageError,
  verifyUploadedImage,
} from "@/server/integrations/storage";

/** Короткая блокировка только конкурентных привязок одного пути в БД. */
export async function lockImagePaths(
  tx: Prisma.TransactionClient,
  paths: readonly string[],
) {
  for (const path of [...new Set(paths)].sort()) {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`timez:image:${path}`}, 0))`;
  }
}

export async function assertImagesUnattached(
  tx: Prisma.TransactionClient,
  paths: string[],
) {
  if (
    paths.length &&
    (await tx.productPhoto.findFirst({
      where: { path: { in: paths } },
      select: { id: true },
    }))
  ) {
    throw new ImageStorageError("IMAGE_ATTACHED");
  }
  // Новые фото магазина допускают только shop/, товары — только products/.
  const shopPaths = paths.filter((path) => path.startsWith("shop/"));
  if (
    shopPaths.length &&
    (await tx.shopInfo.findFirst({
      where: { images: { hasSome: shopPaths } },
      select: { id: true },
    }))
  ) {
    throw new ImageStorageError("IMAGE_ATTACHED");
  }
}

async function withUnattachedImage<T>(
  input: unknown,
  operation: (path: string) => Promise<T>,
): Promise<T> {
  const parsed = storedImagePathSchema.safeParse(input);
  if (!parsed.success) throw new ImageStorageError("INVALID_PATH");
  // Повторное чтение непосредственно перед внешней операцией, без удержания
  // соединения пула. Остаточная гонка с commit описана в STORAGE.md.
  await assertImagesUnattached(getDb(), [parsed.data]);
  return operation(parsed.data);
}

export async function verifyUnattachedImage(input: unknown) {
  try {
    return await withUnattachedImage(input, (path) =>
      verifyUploadedImage(path, { cleanupOnFailure: false }),
    );
  } catch (error) {
    if (
      error instanceof ImageStorageError &&
      ["INVALID_PATH", "IMAGE_ATTACHED"].includes(error.code)
    )
      throw error;
    const parsed = storedImagePathSchema.safeParse(input);
    if (parsed.success && (await cleanupNewImages([parsed.data])).length)
      throw new ImageStorageError("CLEANUP_FAILED");
    throw error;
  }
}

export async function deleteUnattachedImage(input: unknown) {
  return withUnattachedImage(input, deleteProductImage);
}

/** Каждый файл пробуем удалить; сбой одного не оставляет остальные без попытки. */
export async function cleanupNewImages(
  paths: readonly string[],
): Promise<string[]> {
  const failed: string[] = [];
  for (const path of new Set(paths)) {
    try {
      await withUnattachedImage(path, (value) =>
        cleanupProductImage(value, "persistence"),
      );
    } catch (error) {
      // Повторная отправка могла уже завершиться commit: её фото не удаляем.
      if (!(
        error instanceof ImageStorageError && error.code === "IMAGE_ATTACHED"
      ))
        failed.push(path);
    }
  }
  return failed;
}

/** Seed-файлы остаются в public; даже не обращаемся к Storage или БД. */
export function cleanupDetachedImages(paths: readonly string[]) {
  return cleanupNewImages(
    paths.filter((path) => storedImagePathSchema.safeParse(path).success),
  );
}

/**
 * Совместимость пункта 21: persist выполняет атомарную запись и возвращается после commit.
 * Всегда проверяем Storage заново: результат клиентской проверки не является доказательством.
 * Путь должен принадлежать новой загрузке, а не уже привязанной фотографии товара.
 */
export async function saveWithProductImage<T>(
  input: unknown,
  persist: (path: string) => Promise<T>,
): Promise<T> {
  await requireAdmin("mutation");
  const image = await verifyUnattachedImage(input);
  try {
    return await persist(image.path);
  } catch (error) {
    if ((await cleanupNewImages([image.path])).length)
      throw new ImageStorageError("CLEANUP_FAILED");
    throw error;
  }
}
