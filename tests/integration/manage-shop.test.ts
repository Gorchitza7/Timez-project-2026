import { beforeEach, expect, it, vi } from "vitest";
import type { ShopInfo } from "@/lib/validation/shop-info";
import {
  saveShopInfo,
  cancelShopImages,
  getManagedShopInfo,
} from "@/server/shop/manage-shop";
import {
  cleanupDetachedImages,
  deleteUnattachedImage,
  verifyUnattachedImage,
} from "@/server/catalog/product-images";
import {
  createShopImageUpload,
  deleteProductImage,
  verifyUploadedImage,
} from "@/server/integrations/storage";
import {
  setupStorageMock,
  storageState,
  pngBytes,
  storageOrigin,
} from "../support/storage";
const first = "shop/00000000-0000-4000-8000-000000000001.png";
const second = "shop/00000000-0000-4000-8000-000000000002.png";
const seed = "/images/temp/shop.png";
const base: ShopInfo = {
  title: "TIMEZ",
  text: "Описание",
  images: [seed],
  contacts: {
    phone: "",
    email: "",
    address: "",
    workingHours: "",
    telegram: "",
    instagram: "",
  },
};
let current = structuredClone(base);
let depth = 0;
const db = {
  shopInfo: {
    findUnique: vi.fn(async () => structuredClone(current)),
    findFirst: vi.fn(
      async ({ where }: { where: { images: { hasSome: string[] } } }) =>
        current.images.some((path) => where.images.hasSome.includes(path))
          ? { id: 1 }
          : null,
    ),
    update: vi.fn(async ({ data }: { data: ShopInfo }) => {
      current = structuredClone(data);
      return { id: 1 };
    }),
  },
  productPhoto: {
    findFirst: vi.fn(async (): Promise<{ id: string } | null> => null),
  },
  $queryRaw: vi.fn(async () => []),
  $transaction: vi.fn(
    async <T>(run: (tx: Omit<typeof db, "$transaction">) => Promise<T>) => {
      const original = structuredClone(current);
      depth++;
      try {
        return await run(db);
      } catch (error) {
        current = original;
        throw error;
      } finally {
        depth--;
      }
    },
  ),
};
vi.mock("@/server/db", () => ({ getDb: () => db }));
function input(paths = [first]) {
  return {
    ...base,
    images: paths.map((path) => ({ kind: "new" as const, path })),
  };
}
beforeEach(() => {
  current = structuredClone(base);
  depth = 0;
  vi.clearAllMocks();
  setupStorageMock();
  db.shopInfo.findUnique
    .mockReset()
    .mockImplementation(async () => structuredClone(current));
  db.shopInfo.update.mockReset().mockImplementation(async ({ data }) => {
    current = structuredClone(data);
    return { id: 1 };
  });
  db.productPhoto.findFirst.mockReset().mockResolvedValue(null);
  const transport = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation((...args) => {
    expect(depth).toBe(0);
    return transport(...args);
  });
});
it("подписывает shop UUID, проверяет фактический файл и сохраняет только пути", async () => {
  const signed = await createShopImageUpload({
    size: pngBytes.length,
    mimeType: "image/png",
  });
  expect(signed.path).toMatch(/^shop\/[0-9a-f-]+\.png$/);
  expect(await verifyUploadedImage(signed.path)).toEqual({
    path: signed.path,
    url: `${storageOrigin}/storage/v1/object/public/timez-media/${signed.path}`,
  });
  expect(await saveShopInfo(input([signed.path]))).toEqual({
    success: true,
    data: { cleanupFailed: [] },
  });
  expect(current.images).toEqual([signed.path]);
  expect(db.shopInfo.update).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: 1 },
      data: expect.objectContaining({ images: [signed.path] }),
    }),
  );
  expect(storageState.removed).not.toContain(seed);
  expect((await getManagedShopInfo()).images[0]).toEqual({
    path: signed.path,
    url: `${storageOrigin}/storage/v1/object/public/timez-media/${signed.path}`,
  });
});
it("проверяет каждый новый файл, сохраняет порядок и старые изображения без повторной загрузки", async () => {
  expect(
    await saveShopInfo({
      ...base,
      images: [
        { kind: "new", path: second },
        { kind: "existing", path: seed },
        { kind: "new", path: first },
      ],
    }),
  ).toMatchObject({ success: true });
  expect(current.images).toEqual([second, seed, first]);
  expect(
    storageState.calls.filter((call) => call.operation === "info"),
  ).toHaveLength(2);
  expect(
    storageState.calls.filter((call) => call.operation === "download"),
  ).toHaveLength(2);
});
it("сбой записи откатывает данные и компенсирует все новые файлы", async () => {
  db.shopInfo.update.mockRejectedValueOnce(new Error("private database error"));
  const result = await saveShopInfo(input([first, second]));
  expect(result).toMatchObject({
    success: false,
    error: { cleanupFailed: [], discardedPaths: [first, second] },
  });
  expect(current).toEqual(base);
  expect(storageState.removed).toEqual([first, second]);
  expect(JSON.stringify(result)).not.toContain("private");
});
it.each(["signature", "size", "mime"])(
  "не сохраняет неподтверждённый файл: %s",
  async (kind) => {
    if (kind === "signature") storageState.bytes = new Uint8Array([1, 2, 3]);
    if (kind === "size") storageState.metadata.size = 6 * 1024 * 1024;
    if (kind === "mime") storageState.metadata.content_type = "image/jpeg";
    expect(await saveShopInfo(input([first, second]))).toMatchObject({
      success: false,
    });
    expect(db.shopInfo.update).not.toHaveBeenCalled();
    expect(storageState.removed).toEqual([first, second]);
  },
);
it("ошибка формы компенсирует новые загрузки и возвращает поля", async () => {
  expect(await saveShopInfo({ ...input(), title: " " })).toMatchObject({
    success: false,
    error: { fields: { title: expect.any(String) } },
  });
  expect(db.$transaction).not.toHaveBeenCalled();
  expect(storageState.removed).toEqual([first]);
});
it("чужое existing-изображение не привязывается; файлы товаров не принимаются", async () => {
  expect(
    await saveShopInfo({
      ...base,
      images: [{ kind: "existing", path: second }],
    }),
  ).toMatchObject({ success: false });
  expect(
    await saveShopInfo(input([first.replace("shop/", "products/")])),
  ).toMatchObject({ success: false });
  expect(db.shopInfo.update).not.toHaveBeenCalled();
  expect(storageState.calls).toHaveLength(0);
});
it("привязанные изображения защищены от удаления, проверки и компенсации повторного сохранения", async () => {
  current.images = [first];
  await expect(deleteUnattachedImage(first)).rejects.toMatchObject({
    code: "IMAGE_ATTACHED",
  });
  await expect(verifyUnattachedImage(first)).rejects.toMatchObject({
    code: "IMAGE_ATTACHED",
  });
  expect(await saveShopInfo(input())).toMatchObject({ success: false });
  expect(await cancelShopImages([first])).toEqual({
    success: true,
    data: { cleanupFailed: [] },
  });
  expect(storageState.calls).toHaveLength(0);
  expect(current.images).toEqual([first]);
});
it("повторно проверяет привязку внутри транзакции", async () => {
  db.shopInfo.findFirst
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 1 });
  expect(await saveShopInfo(input())).toMatchObject({ success: false });
  expect(db.shopInfo.update).not.toHaveBeenCalled();
});
it("удаляет старый shop-файл только после commit; seed только отвязывает", async () => {
  current.images = [first, seed];
  expect(await saveShopInfo({ ...base, images: [] })).toEqual({
    success: true,
    data: { cleanupFailed: [] },
  });
  expect(current.images).toEqual([]);
  expect(storageState.removed).toEqual([first]);
  vi.clearAllMocks();
  storageState.calls = [];
  expect(await cleanupDetachedImages([seed])).toEqual([]);
  expect(storageState.calls).toHaveLength(0);
  expect(db.shopInfo.findFirst).not.toHaveBeenCalled();
});
it("ошибка очистки после commit не отменяет успешное сохранение; возможна повторная очистка", async () => {
  current.images = [first];
  storageState.failures.remove = "response";
  expect(await saveShopInfo(input([second]))).toEqual({
    success: true,
    data: { cleanupFailed: [first] },
  });
  expect(current.images).toEqual([second]);
  storageState.failures = {};
  expect(await cancelShopImages([first])).toEqual({
    success: true,
    data: { cleanupFailed: [] },
  });
  expect(storageState.removed).toEqual([first]);
});
it("ошибка компенсации возвращает пути повторной очистки", async () => {
  db.shopInfo.update.mockRejectedValueOnce(new Error("failure"));
  storageState.failures.remove = "throw";
  expect(await saveShopInfo(input([first, second]))).toMatchObject({
    success: false,
    error: { cleanupFailed: [first, second], discardedPaths: [] },
  });
  expect(current).toEqual(base);
});
it("удаление принимает shop UUID, но отклоняет произвольный путь до Storage", async () => {
  await deleteProductImage(first);
  expect(storageState.removed).toEqual([first]);
  storageState.calls = [];
  for (const path of [
    "shop/file.png",
    "/images/seed.png",
    `${first}\n`,
    "shop/../private.png",
    `https://example.test/${first}`,
  ])
    await expect(deleteProductImage(path)).rejects.toMatchObject({
      code: "INVALID_PATH",
    });
  expect(await cancelShopImages(["shop/file.png"])).toMatchObject({
    success: false,
  });
  expect(storageState.calls).toHaveLength(0);
});
