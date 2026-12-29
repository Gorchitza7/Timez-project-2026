import { z } from "zod";
import { PRODUCT_IMAGE_MAX_BYTES } from "@/lib/constants";

export const imageExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export const imageUploadSchema = z.strictObject({
  size: z.int().positive().max(PRODUCT_IMAGE_MAX_BYTES),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

// Только канонические пути, которые создаёт randomUUID() на сервере.
export const productImagePathSchema = z
  .string()
  .regex(
    /^products\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$(?![\s\S])/,
  );

export const shopImagePathSchema = z
  .string()
  .regex(
    /^shop\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$(?![\s\S])/,
  );
export const storedImagePathSchema = z.union([
  productImagePathSchema,
  shopImagePathSchema,
]);

export type ImageUploadInput = z.infer<typeof imageUploadSchema>;
export type ImageMimeType = ImageUploadInput["mimeType"];
export interface SignedImageUpload {
  path: string;
  signedUrl: string;
}
export interface VerifiedImage {
  path: string;
  url: string;
}

export const imageErrorMessages = {
  IMAGE_ATTACHED:
    "Изображение уже используется. Измените его в соответствующей форме.",
  INVALID_FILE: "Выберите файл JPG, PNG или WebP размером до 5 МБ.",
  INVALID_PATH: "Некорректный путь изображения.",
  INVALID_IMAGE:
    "Содержимое изображения не соответствует его формату или размеру.",
  STORAGE_UNAVAILABLE: "Хранилище временно недоступно. Попробуйте позже.",
  CLEANUP_FAILED:
    "Операция не завершена: не удалось удалить файл после ошибки. Повторите удаление.",
} as const;

export type ImageErrorCode = keyof typeof imageErrorMessages;
export type ImageActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: { code: ImageErrorCode; message: string } };
