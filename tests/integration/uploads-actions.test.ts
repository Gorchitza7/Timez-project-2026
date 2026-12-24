import { beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  hasCookie: true,
  session: { adminId: "synthetic-admin", sessionVersion: 1 } as unknown,
  findUnique: vi.fn(),
  destroy: vi.fn(),
  findPhoto: vi.fn(),
  queryRaw: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ has: () => auth.hasCookie }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/server/auth/session", () => ({
  getAdminSession: async () => auth.session,
  destroyAdminSession: auth.destroy,
}));
vi.mock("@/server/db", () => ({
  getDb: () => ({
    admin: { findUnique: auth.findUnique },
    productPhoto: { findFirst: auth.findPhoto },
    $transaction: async <T>(
      run: (tx: {
        productPhoto: { findFirst: typeof auth.findPhoto };
        $queryRaw: typeof auth.queryRaw;
      }) => Promise<T>,
    ) =>
      run({
        productPhoto: { findFirst: auth.findPhoto },
        $queryRaw: auth.queryRaw,
      }),
  }),
}));

import {
  createImageUploadAction,
  deleteImageAction,
  verifyImageUploadAction,
} from "@/actions/uploads";
import ImagesPage from "@/app/manage-store/images/page";
import { saveWithProductImage } from "@/server/catalog/product-images";
import {
  imagePath,
  pngBytes,
  setupStorageMock,
  storageSecret,
  storageState,
} from "../support/storage";

beforeEach(() => {
  setupStorageMock();
  auth.hasCookie = true;
  auth.session = { adminId: "synthetic-admin", sessionVersion: 1 };
  auth.findUnique
    .mockReset()
    .mockResolvedValue({ id: "synthetic-admin", sessionVersion: 1 });
  auth.destroy.mockReset();
  auth.findPhoto.mockReset().mockResolvedValue(null);
  auth.queryRaw.mockReset().mockResolvedValue([]);
});

it("прямые Actions, страница и сохранение без сессии отклоняются до Storage и БД", async () => {
  auth.hasCookie = false;
  const persist = vi.fn();
  for (const invoke of [
    () =>
      createImageUploadAction({ size: pngBytes.length, mimeType: "image/png" }),
    () => verifyImageUploadAction(imagePath),
    () => deleteImageAction(imagePath),
    () => saveWithProductImage(imagePath, persist),
    () => ImagesPage(),
  ])
    await expect(invoke()).rejects.toThrow("redirect:/manage-store");
  expect(fetch).not.toHaveBeenCalled();
  expect(persist).not.toHaveBeenCalled();
  expect(auth.findUnique).not.toHaveBeenCalled();
});
it.each(["damaged", "version", "deleted"])(
  "все операции повторно проверяют недействительную сессию: %s",
  async (kind) => {
    if (kind === "damaged") auth.session = null;
    if (kind === "version")
      auth.findUnique.mockResolvedValue({
        id: "synthetic-admin",
        sessionVersion: 2,
      });
    if (kind === "deleted") auth.findUnique.mockResolvedValue(null);
    for (const invoke of [
      () => createImageUploadAction({ size: 10, mimeType: "image/png" }),
      () => verifyImageUploadAction(imagePath),
      () => deleteImageAction(imagePath),
      () => saveWithProductImage(imagePath, vi.fn()),
    ])
      await expect(invoke()).rejects.toThrow("redirect:/manage-store");
    expect(auth.destroy).toHaveBeenCalledTimes(4);
    expect(fetch).not.toHaveBeenCalled();
  },
);
it("после проверки сессии Actions выполняют выдачу URL, проверку и удаление", async () => {
  expect(
    await createImageUploadAction({
      size: pngBytes.length,
      mimeType: "image/png",
    }),
  ).toMatchObject({ success: true });
  expect(await verifyImageUploadAction(imagePath)).toMatchObject({
    success: true,
    data: { path: imagePath },
  });
  expect(await deleteImageAction(imagePath)).toEqual({
    success: true,
    data: null,
  });
  expect(auth.findUnique).toHaveBeenCalledTimes(3);
});
it("вызывает persist только после проверки, передаёт путь без URL и ключа", async () => {
  const persist = vi.fn(async (path: string) => {
    expect(storageState.calls.map((call) => call.operation)).toEqual([
      "info",
      "download",
    ]);
    return { savedPath: path };
  });
  expect(await saveWithProductImage(imagePath, persist)).toEqual({
    savedPath: imagePath,
  });
  expect(persist).toHaveBeenCalledExactlyOnceWith(imagePath);
  expect(storageState.removed).toEqual([]);
});
it("не вызывает запись при неверном изображении или произвольном пути", async () => {
  const persist = vi.fn();
  storageState.bytes = new Uint8Array(pngBytes.length);
  await expect(saveWithProductImage(imagePath, persist)).rejects.toMatchObject({
    code: "INVALID_IMAGE",
  });
  expect(storageState.removed).toEqual([imagePath]);
  await expect(saveWithProductImage("../other", persist)).rejects.toMatchObject(
    { code: "INVALID_PATH" },
  );
  expect(persist).not.toHaveBeenCalled();
});
it("откатывает загрузку при отказе записи и сохраняет исходную ошибку для серверного вызывающего кода", async () => {
  const writeFailure = new Error("synthetic database failure");
  const persist = vi.fn().mockRejectedValue(writeFailure);
  await expect(saveWithProductImage(imagePath, persist)).rejects.toBe(
    writeFailure,
  );
  expect(storageState.calls.map((call) => call.operation)).toEqual([
    "info",
    "download",
    "remove",
  ]);
  expect(storageState.removed).toEqual([imagePath]);
  expect(console.error).not.toHaveBeenCalled();
});
it.each(["response", "throw"] as const)(
  "сбой компенсации %s не скрывается и не раскрывает исходные ошибки",
  async (failure) => {
    storageState.failures.remove = failure;
    const persist = vi
      .fn()
      .mockRejectedValue(new Error(`private database url ${storageSecret}`));
    await expect(
      saveWithProductImage(imagePath, persist),
    ).rejects.toMatchObject({ code: "CLEANUP_FAILED" });
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      "STORAGE_CLEANUP_FAILED",
      { reason: "persistence" },
    );
  },
);
it("Action сообщает сбой очистки клиенту безопасным кодом", async () => {
  storageState.metadata.content_type = "text/html";
  storageState.failures.remove = "response";
  const result = await verifyImageUploadAction(imagePath);
  expect(result).toMatchObject({
    success: false,
    error: { code: "CLEANUP_FAILED" },
  });
  expect(JSON.stringify(result)).not.toContain(storageSecret);
  expect(JSON.stringify(result)).not.toContain("private error");
});
it("Action не принимает имя/путь от клиента для подписи и не удаляет произвольные пути", async () => {
  expect(
    await createImageUploadAction({
      size: 10,
      mimeType: "image/png",
      path: imagePath,
    }),
  ).toMatchObject({ success: false, error: { code: "INVALID_FILE" } });
  expect(await deleteImageAction("/images/temp/product.png")).toMatchObject({
    success: false,
    error: { code: "INVALID_PATH" },
  });
  expect(fetch).not.toHaveBeenCalled();
});
