import "server-only";
import type { ImageMimeType } from "@/lib/validation/storage";

function matches(
  bytes: Uint8Array,
  offset: number,
  signature: readonly number[],
) {
  return signature.every((value, index) => bytes[offset + index] === value);
}

/** Проверка контейнера и сигнатуры; это не декодер всех пикселей изображения. */
export function detectImageMime(bytes: Uint8Array): ImageMimeType | null {
  if (
    bytes.length >= 5 &&
    matches(bytes, 0, [0xff, 0xd8, 0xff]) &&
    matches(bytes, bytes.length - 2, [0xff, 0xd9])
  )
    return "image/jpeg";

  if (
    bytes.length >= 45 &&
    matches(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) &&
    matches(bytes, 8, [0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]) &&
    matches(bytes, bytes.length - 12, [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44])
  )
    return "image/png";

  if (
    bytes.length >= 20 &&
    matches(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    matches(bytes, 8, [0x57, 0x45, 0x42, 0x50]) &&
    matches(bytes, 12, [0x56, 0x50, 0x38]) &&
    [0x20, 0x4c, 0x58].includes(bytes[15])
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const chunkSize = view.getUint32(16, true);
    if (
      view.getUint32(4, true) === bytes.length - 8 &&
      chunkSize > 0 &&
      20 + chunkSize + (chunkSize % 2) <= bytes.length
    )
      return "image/webp";
  }
  return null;
}
