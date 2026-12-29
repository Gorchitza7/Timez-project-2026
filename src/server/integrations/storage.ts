import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { STORAGE_TIMEOUT_MS } from "@/lib/constants";
import {
  imageErrorMessages,
  imageExtensions,
  imageUploadSchema,
  storedImagePathSchema,
  type ImageErrorCode,
  type SignedImageUpload,
  type VerifiedImage,
} from "@/lib/validation/storage";
import { getStorageEnv, getStoragePublicEnv } from "@/server/env";
import { detectImageMime } from "./image-signature";

export class ImageStorageError extends Error {
  constructor(readonly code: ImageErrorCode) {
    super(imageErrorMessages[code]);
    this.name = "ImageStorageError";
  }
}

function bucket() {
  const env = getStorageEnv();
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
        }),
    },
  }).storage.from(env.SUPABASE_STORAGE_BUCKET);
}

function imagePath(input: unknown): string {
  const result = storedImagePathSchema.safeParse(input);
  if (!result.success) throw new ImageStorageError("INVALID_PATH");
  return result.data;
}

/** Для DTO витрины; в БД остаётся исходный путь, а не URL. */
export function getProductImageUrl(path: string): string {
  if (
    /^\/(?!\/)[a-zA-Z0-9_./-]+$(?![\s\S])/.test(path) &&
    !path.split("/").includes("..")
  ) {
    return path;
  }
  const validPath = imagePath(path);
  const env = getStoragePublicEnv();
  return new URL(
    `/storage/v1/object/public/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${validPath}`,
    env.SUPABASE_URL,
  ).href;
}

/** Внешний вызов только из Action после requireAdmin; имя клиента не принимается. */
export async function createProductImageUpload(
  input: unknown,
): Promise<SignedImageUpload> {
  return createImageUpload(input, "products");
}

export async function createShopImageUpload(
  input: unknown,
): Promise<SignedImageUpload> {
  return createImageUpload(input, "shop");
}

async function createImageUpload(
  input: unknown,
  folder: "products" | "shop",
): Promise<SignedImageUpload> {
  const parsed = imageUploadSchema.safeParse(input);
  if (!parsed.success) throw new ImageStorageError("INVALID_FILE");
  const path = `${folder}/${randomUUID()}.${imageExtensions[parsed.data.mimeType]}`;
  try {
    // SDK 2.120.0: URL действует 2 часа, expiresIn не поддерживается.
    const { data, error } = await bucket().createSignedUploadUrl(path, {
      upsert: false,
    });
    if (error || !data) throw new ImageStorageError("STORAGE_UNAVAILABLE");
    return { path, signedUrl: data.signedUrl };
  } catch {
    throw new ImageStorageError("STORAGE_UNAVAILABLE");
  }
}

/** Только после requireAdmin либо для компенсации уже авторизованной операции. */
export async function deleteProductImage(input: unknown): Promise<void> {
  const path = imagePath(input);
  try {
    const { error } = await bucket().remove([path]);
    if (error) throw new ImageStorageError("STORAGE_UNAVAILABLE");
  } catch {
    throw new ImageStorageError("STORAGE_UNAVAILABLE");
  }
}

/** Не подавляет сбой очистки и никогда не пишет исходную ошибку SDK/БД в журнал. */
export async function cleanupProductImage(
  path: string,
  reason: "validation" | "persistence",
): Promise<void> {
  try {
    await deleteProductImage(path);
  } catch {
    console.error("STORAGE_CLEANUP_FAILED", { reason });
    throw new ImageStorageError("CLEANUP_FAILED");
  }
}

async function readImageBytes(
  stream: ReadableStream<Uint8Array>,
  size: number,
): Promise<Uint8Array> {
  const bytes = new Uint8Array(size);
  const reader = stream.getReader();
  let offset = 0;
  let complete = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        complete = true;
        break;
      }
      if (offset + value.byteLength > size)
        throw new ImageStorageError("INVALID_IMAGE");
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (offset !== size) throw new ImageStorageError("INVALID_IMAGE");
    return bytes;
  } finally {
    if (!complete) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/** Проверяет реальный объект перед привязкой; непроверенный объект удаляется. */
export async function verifyUploadedImage(
  input: unknown,
  options: { cleanupOnFailure?: boolean } = {},
): Promise<VerifiedImage> {
  const path = imagePath(input);
  try {
    const storage = bucket();
    const info = await storage.info(path);
    if (info.error || !info.data)
      throw new ImageStorageError("STORAGE_UNAVAILABLE");
    const metadata = imageUploadSchema.safeParse({
      size: info.data.size,
      mimeType: info.data.contentType,
    });
    if (
      !metadata.success ||
      (info.data.contentEncoding && info.data.contentEncoding !== "identity") ||
      !path.endsWith(`.${imageExtensions[metadata.data.mimeType]}`)
    )
      throw new ImageStorageError("INVALID_IMAGE");

    // Поток ограничен проверенным размером (не больше 5 МБ), даже при ложных метаданных.
    const download = await storage.download(path).asStream();
    if (download.error || !download.data)
      throw new ImageStorageError("STORAGE_UNAVAILABLE");
    const bytes = await readImageBytes(download.data, metadata.data.size);
    if (detectImageMime(bytes) !== metadata.data.mimeType)
      throw new ImageStorageError("INVALID_IMAGE");
    return { path, url: getProductImageUrl(path) };
  } catch (error) {
    if (options.cleanupOnFailure !== false)
      await cleanupProductImage(path, "validation");
    if (error instanceof ImageStorageError) throw error;
    throw new ImageStorageError("STORAGE_UNAVAILABLE");
  }
}
