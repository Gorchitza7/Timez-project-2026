import { beforeEach, expect, it, vi } from "vitest";
import { PRODUCT_IMAGE_MAX_BYTES } from "@/lib/constants";
import {
  imageUploadSchema,
  productImagePathSchema,
} from "@/lib/validation/storage";
import { getStorageEnv, getStoragePublicEnv } from "@/server/env";
import { detectImageMime } from "@/server/integrations/image-signature";
import { getProductImageUrl } from "@/server/integrations/storage";
import {
  imagePath,
  jpegBytes,
  pngBytes,
  webpBytes,
  setupStorageMock,
  storageOrigin,
  storageSecret,
} from "../support/storage";

beforeEach(setupStorageMock);

it.each([
  [pngBytes, "image/png"],
  [jpegBytes, "image/jpeg"],
  [webpBytes, "image/webp"],
] as const)("распознаёт сигнатуру контейнера %#", (bytes, mime) => {
  expect(detectImageMime(bytes)).toBe(mime);
  expect(detectImageMime(bytes.subarray(0, 4))).toBeNull();
});
it("не принимает HTML, SVG, текст с расширением PNG и повреждённый RIFF", () => {
  for (const text of [
    "<svg></svg>",
    "<html>image.png</html>",
    "RIFFxxxxWEBPbad!",
    "",
  ]) {
    expect(detectImageMime(new TextEncoder().encode(text))).toBeNull();
  }
  const wrongSize = webpBytes.slice();
  wrongSize[4] = 255;
  expect(detectImageMime(wrongSize)).toBeNull();
  expect(detectImageMime(pngBytes.subarray(0, -12))).toBeNull();
});
it.each([0, -1, 1.5, PRODUCT_IMAGE_MAX_BYTES + 1, Number.POSITIVE_INFINITY])(
  "отклоняет размер %s",
  (size) => {
    expect(
      imageUploadSchema.safeParse({ size, mimeType: "image/png" }).success,
    ).toBe(false);
  },
);
it("принимает границу 5 МБ, отклоняет лишние поля и недопустимый MIME", () => {
  expect(
    imageUploadSchema.safeParse({
      size: PRODUCT_IMAGE_MAX_BYTES,
      mimeType: "image/png",
    }).success,
  ).toBe(true);
  expect(
    imageUploadSchema.safeParse({ size: 10, mimeType: "image/svg+xml" })
      .success,
  ).toBe(false);
  expect(
    imageUploadSchema.safeParse({
      size: 10,
      mimeType: "image/png",
      name: "evil.jpg",
    }).success,
  ).toBe(false);
});
it.each([
  "../secret.png",
  "/images/temp/image.png",
  `/${imagePath}`,
  `${imagePath}?x=1`,
  `${imagePath}\n`,
  imagePath.replace("products/", "shop/"),
  imagePath.replace("products/", "products/../products/"),
  imagePath.replace("/", "%2f"),
  imagePath.replace("/", "\\"),
  imagePath.replace(".png", ".svg"),
  imagePath.replace(".png", ".PNG"),
  "products/user-name.png",
  `${storageOrigin}/${imagePath}`,
])("отклоняет произвольный путь: %s", (path) => {
  expect(productImagePathSchema.safeParse(path).success).toBe(false);
});
it("формирует публичный URL без ключа и сохраняет /images без конфигурации Supabase", () => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  expect(getProductImageUrl(imagePath)).toBe(
    `${storageOrigin}/storage/v1/object/public/timez-media/${imagePath}`,
  );
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_STORAGE_BUCKET", "");
  expect(getProductImageUrl("/images/temp/watch.png")).toBe(
    "/images/temp/watch.png",
  );
  expect(getProductImageUrl("/first.png")).toBe("/first.png");
  expect(() => getProductImageUrl("//other.test/image.png")).toThrow();
  expect(() => getProductImageUrl("/images/../secret.png")).toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
it("env принимает sb_secret и legacy JWT без предположения о JWT для нового ключа", () => {
  expect(getStorageEnv().SUPABASE_SERVICE_ROLE_KEY).toBe(storageSecret);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic.legacy.jwt");
  expect(getStorageEnv().SUPABASE_SERVICE_ROLE_KEY).toBe(
    "synthetic.legacy.jwt",
  );
  expect(getStoragePublicEnv()).not.toHaveProperty("SUPABASE_SERVICE_ROLE_KEY");
});
it.each([
  ["SUPABASE_URL", "ftp://storage.test"],
  ["SUPABASE_URL", `https://user:${storageSecret}@storage.test`],
  ["SUPABASE_URL", `https://storage.test/?key=${storageSecret}`],
  ["SUPABASE_STORAGE_BUCKET", "../other"],
  ["SUPABASE_SERVICE_ROLE_KEY", ""],
])("ошибка env безопасна: %s", (field, value) => {
  vi.stubEnv(field, value);
  expect(getStorageEnv).toThrow("Некорректная серверная конфигурация Storage");
  expect(console.error).not.toHaveBeenCalled();
});
