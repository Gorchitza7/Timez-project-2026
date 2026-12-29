import { beforeEach, expect, it } from "vitest";
import { PRODUCT_IMAGE_MAX_BYTES } from "@/lib/constants";
import { productImagePathSchema } from "@/lib/validation/storage";
import {
  createProductImageUpload,
  deleteProductImage,
  verifyUploadedImage,
} from "@/server/integrations/storage";
import {
  imagePath,
  jpegBytes,
  pngBytes,
  webpBytes,
  setupStorageMock,
  storageOrigin,
  storageSecret,
  storageState,
} from "../support/storage";

beforeEach(setupStorageMock);

it("SDK подписывает уникальный серверный путь, upsert не разрешён, service key остаётся в серверном transport", async () => {
  const input = { size: pngBytes.length, mimeType: "image/png" };
  const first = await createProductImageUpload(input);
  const second = await createProductImageUpload(input);
  expect(first.path).not.toBe(second.path);
  expect(productImagePathSchema.safeParse(first.path).success).toBe(true);
  expect(first.signedUrl).toBe(
    `${storageOrigin}/storage/v1/object/upload/sign/timez-media/${first.path}?token=synthetic-scoped-token`,
  );
  expect(JSON.stringify(first)).not.toContain(storageSecret);
  const request = storageState.calls[0];
  expect(request.init?.method).toBe("POST");
  expect(request.init?.cache).toBe("no-store");
  expect(request.init?.signal).toBeInstanceOf(AbortSignal);
  const headers = new Headers(request.init?.headers);
  expect(headers.get("apikey")).toBe(storageSecret);
  expect(headers.get("x-upsert")).not.toBe("true");
});
it.each([
  { size: 10, mimeType: "image/png", name: "user.jpg" },
  { size: 10, mimeType: "image/svg+xml" },
  { size: PRODUCT_IMAGE_MAX_BYTES + 1, mimeType: "image/png" },
  { size: 0, mimeType: "image/png" },
])("не подписывает неверный запрос %#", async (input) => {
  await expect(createProductImageUpload(input)).rejects.toMatchObject({
    code: "INVALID_FILE",
  });
  expect(fetch).not.toHaveBeenCalled();
});
it.each([
  [pngBytes, "image/png", "png"],
  [jpegBytes, "image/jpeg", "jpg"],
  [webpBytes, "image/webp", "webp"],
] as const)(
  "проверяет фактические байты и MIME через настоящий SDK: %s",
  async (bytes, mimeType, ext) => {
    storageState.bytes = bytes;
    storageState.metadata = { size: bytes.length, content_type: mimeType };
    const path = imagePath.replace(".png", `.${ext}`);
    expect(await verifyUploadedImage(path)).toEqual({
      path,
      url: `${storageOrigin}/storage/v1/object/public/timez-media/${path}`,
    });
    expect(storageState.calls.map((call) => call.operation)).toEqual([
      "info",
      "download",
    ]);
    expect(storageState.removed).toEqual([]);
  },
);
it.each([
  { size: 0, content_type: "image/png" },
  { size: PRODUCT_IMAGE_MAX_BYTES + 1, content_type: "image/png" },
  { size: pngBytes.length, content_type: "image/svg+xml" },
  { size: pngBytes.length, content_type: "image/jpeg" },
  {
    size: pngBytes.length,
    content_type: "image/png",
    content_encoding: "gzip",
  },
  { content_type: "image/png" },
])(
  "удаляет файл с недопустимыми фактическими метаданными до скачивания %#",
  async (metadata) => {
    storageState.metadata = metadata;
    await expect(verifyUploadedImage(imagePath)).rejects.toMatchObject({
      code: "INVALID_IMAGE",
    });
    expect(storageState.calls.map((call) => call.operation)).toEqual([
      "info",
      "remove",
    ]);
    expect(storageState.removed).toEqual([imagePath]);
  },
);
it.each([jpegBytes, new TextEncoder().encode("<svg>forged.png</svg>")])(
  "удаляет подделку с MIME и расширением PNG %#",
  async (bytes) => {
    storageState.bytes = bytes;
    storageState.metadata.size = bytes.length;
    await expect(verifyUploadedImage(imagePath)).rejects.toMatchObject({
      code: "INVALID_IMAGE",
    });
    expect(storageState.removed).toEqual([imagePath]);
  },
);
it.each([pngBytes.length - 1, pngBytes.length + 1])(
  "отклоняет отличие фактического размера от метаданных: %s",
  async (size) => {
    storageState.metadata.size = size;
    await expect(verifyUploadedImage(imagePath)).rejects.toMatchObject({
      code: "INVALID_IMAGE",
    });
    expect(storageState.removed).toEqual([imagePath]);
  },
);
it("проверяет файл ровно 5 МБ; превышение фактическим потоком отклоняется", async () => {
  const bytes = new Uint8Array(PRODUCT_IMAGE_MAX_BYTES);
  bytes.set(jpegBytes.subarray(0, -2));
  bytes.set([0xff, 0xd9], bytes.length - 2);
  storageState.bytes = bytes;
  storageState.metadata = { size: bytes.length, content_type: "image/jpeg" };
  const path = imagePath.replace(".png", ".jpg");
  await expect(verifyUploadedImage(path)).resolves.toHaveProperty("path", path);
  storageState.bytes = new Uint8Array(PRODUCT_IMAGE_MAX_BYTES + 1);
  await expect(verifyUploadedImage(path)).rejects.toMatchObject({
    code: "INVALID_IMAGE",
  });
  expect(storageState.removed).toEqual([path]);
});
it.each([
  "../secret",
  "/images/temp/file.png",
  imagePath.replace("products/", "shop/../"),
  `${imagePath}?token=x`,
  `${imagePath}\n`,
])(
  "отклоняет удаление и проверку произвольного пути без обращения к Storage: %s",
  async (path) => {
    await expect(deleteProductImage(path)).rejects.toMatchObject({
      code: "INVALID_PATH",
    });
    await expect(verifyUploadedImage(path)).rejects.toMatchObject({
      code: "INVALID_PATH",
    });
    expect(fetch).not.toHaveBeenCalled();
  },
);
it("удаляет только точный путь без удаления каталога", async () => {
  await deleteProductImage(imagePath);
  expect(storageState.removed).toEqual([imagePath]);
});
it.each(["response", "throw"] as const)(
  "ошибка SDK при подписи/удалении не раскрывается: %s",
  async (failure) => {
    storageState.failures = { sign: failure, remove: failure };
    await expect(
      createProductImageUpload({ size: 10, mimeType: "image/png" }),
    ).rejects.toMatchObject({ code: "STORAGE_UNAVAILABLE" });
    await expect(deleteProductImage(imagePath)).rejects.toMatchObject({
      code: "STORAGE_UNAVAILABLE",
    });
    expect(console.error).not.toHaveBeenCalled();
  },
);
it.each(["info", "download"] as const)(
  "сбой %s блокирует принятие и запускает очистку",
  async (operation) => {
    storageState.failures[operation] = "response";
    await expect(verifyUploadedImage(imagePath)).rejects.toMatchObject({
      code: "STORAGE_UNAVAILABLE",
    });
    expect(storageState.removed).toEqual([imagePath]);
  },
);
it.each(["response", "throw"] as const)(
  "сбой удаления отклонённого файла явно сообщается и безопасно логируется: %s",
  async (failure) => {
    storageState.metadata.content_type = "text/html";
    storageState.failures.remove = failure;
    await expect(verifyUploadedImage(imagePath)).rejects.toMatchObject({
      code: "CLEANUP_FAILED",
    });
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      "STORAGE_CLEANUP_FAILED",
      { reason: "validation" },
    );
  },
);
