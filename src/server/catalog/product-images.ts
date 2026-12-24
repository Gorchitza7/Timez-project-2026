import "server-only";
import { requireAdmin } from "@/server/auth/guard";
import {
  cleanupProductImage,
  verifyUploadedImage,
} from "@/server/integrations/storage";

/**
 * Для пункта 22: persist выполняет атомарную запись в БД и возвращается после commit.
 * Всегда проверяем Storage заново: результат клиентской проверки не является доказательством.
 * Путь должен принадлежать новой загрузке, а не уже привязанной фотографии товара.
 */
export async function saveWithProductImage<T>(
  input: unknown,
  persist: (path: string) => Promise<T>,
): Promise<T> {
  await requireAdmin("mutation");
  const image = await verifyUploadedImage(input);
  try {
    return await persist(image.path);
  } catch (error) {
    await cleanupProductImage(image.path, "persistence");
    throw error;
  }
}
