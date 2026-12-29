import { beforeEach, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({
  hasCookie: true,
  session: { adminId: "synthetic-admin", sessionVersion: 1 } as unknown,
  findAdmin: vi.fn(),
  destroy: vi.fn(),
  refresh: vi.fn(),
  revalidate: vi.fn(),
  updateTag: vi.fn(),
  count: vi.fn(),
  findOrder: vi.fn(),
  updateOrder: vi.fn(),
  findShop: vi.fn(),
  updateShop: vi.fn(),
  query: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ has: () => auth.hasCookie }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("next/cache", () => ({
  refresh: auth.refresh,
  revalidatePath: auth.revalidate,
  updateTag: auth.updateTag,
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("@/server/auth/session", () => ({
  getAdminSession: async () => auth.session,
  destroyAdminSession: auth.destroy,
}));
vi.mock("@/server/db", () => ({
  getDb: () => ({
    admin: { findUnique: auth.findAdmin },
    order: {
      count: auth.count,
      findUnique: auth.findOrder,
      updateMany: auth.updateOrder,
    },
    shopInfo: { findUnique: auth.findShop, update: auth.updateShop },
    $transaction: auth.transaction,
  }),
}));
import { changeOrderStatusAction } from "@/actions/orders";
import {
  saveShopInfoAction,
  cancelShopImagesAction,
} from "@/actions/shop-info";
import {
  createShopImageUploadAction,
  verifyImageUploadAction,
  deleteImageAction,
} from "@/actions/uploads";
import OrdersPage from "@/app/manage-store/orders/page";
import OrderPage from "@/app/manage-store/orders/[id]/page";
import ShopPage from "@/app/manage-store/(panel)/about/page";
import { getPublicShopInfo } from "@/server/shop/public-shop-info";
const shop = {
  title: "TIMEZ",
  text: "",
  images: [],
  contacts: {
    phone: "",
    email: "",
    address: "",
    workingHours: "",
    telegram: "",
    instagram: "",
  },
};
const path = "shop/00000000-0000-4000-8000-000000000001.png";
const actions = [
  () => changeOrderStatusAction({ id: 1, status: "COMPLETED" }),
  () => saveShopInfoAction(shop),
  () => cancelShopImagesAction([path]),
  () => createShopImageUploadAction({ size: 10, mimeType: "image/png" }),
  () => verifyImageUploadAction(path),
  () => deleteImageAction(path),
];
const pages = [
  () => OrdersPage({ searchParams: Promise.resolve({}) }),
  () => OrderPage({ params: Promise.resolve({ id: "1" }) }),
  () => ShopPage(),
];
beforeEach(() => {
  vi.clearAllMocks();
  auth.hasCookie = true;
  auth.session = { adminId: "synthetic-admin", sessionVersion: 1 };
  auth.findAdmin
    .mockReset()
    .mockResolvedValue({ id: "synthetic-admin", sessionVersion: 1 });
  auth.findShop.mockReset().mockResolvedValue(shop);
  auth.updateShop.mockReset().mockResolvedValue({ id: 1 });
  auth.updateOrder.mockReset().mockResolvedValue({ count: 1 });
  auth.transaction.mockReset().mockImplementation(async (run) =>
    run({
      shopInfo: { findUnique: auth.findShop, update: auth.updateShop },
      $queryRaw: auth.query,
    }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Network forbidden");
    }),
  );
});
it("каждая страница и каждый Action без сессии отказывают до БД и Storage", async () => {
  auth.hasCookie = false;
  for (const invoke of [...actions, ...pages])
    await expect(invoke()).rejects.toThrow("redirect:/manage-store");
  for (const fn of [
    auth.findAdmin,
    auth.findShop,
    auth.count,
    auth.findOrder,
    auth.updateOrder,
    auth.updateShop,
    auth.transaction,
    auth.refresh,
    auth.revalidate,
    auth.updateTag,
    fetch,
  ])
    expect(fn).not.toHaveBeenCalled();
});
it.each(["damaged", "revoked", "deleted"])(
  "Actions и страницы повторно проверяют сессию %s",
  async (kind) => {
    if (kind === "damaged") auth.session = null;
    if (kind === "revoked")
      auth.findAdmin.mockResolvedValue({
        id: "synthetic-admin",
        sessionVersion: 2,
      });
    if (kind === "deleted") auth.findAdmin.mockResolvedValue(null);
    for (const invoke of actions)
      await expect(invoke()).rejects.toThrow("redirect:/manage-store");
    for (const invoke of pages)
      await expect(invoke()).rejects.toThrow(
        "redirect:/manage-store/session-expired",
      );
    expect(auth.destroy).toHaveBeenCalledTimes(actions.length);
    expect(auth.transaction).not.toHaveBeenCalled();
    expect(auth.updateOrder).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);
it("статус обновляет интерфейс только после успешной записи", async () => {
  expect(await changeOrderStatusAction({ id: 1, status: "NEW" })).toMatchObject(
    { success: true },
  );
  expect(auth.refresh).toHaveBeenCalledOnce();
  auth.refresh.mockClear();
  auth.updateOrder.mockRejectedValueOnce(new Error("Synthetic PII"));
  expect(await changeOrderStatusAction({ id: 1, status: "NEW" })).toMatchObject(
    { success: false },
  );
  expect(auth.refresh).not.toHaveBeenCalled();
});
it("сохранение инвалидирует общий тег, публичный layout и форму после commit", async () => {
  auth.updateShop.mockImplementationOnce(async () => {
    expect(auth.updateTag).not.toHaveBeenCalled();
    expect(auth.revalidate).not.toHaveBeenCalled();
    return { id: 1 };
  });
  expect(await saveShopInfoAction(shop)).toMatchObject({ success: true });
  expect(auth.updateTag).toHaveBeenCalledExactlyOnceWith("shop-info");
  expect(auth.revalidate.mock.calls).toEqual([
    ["/(public)", "layout"],
    ["/manage-store/about"],
  ]);
  auth.updateTag.mockClear();
  auth.revalidate.mockClear();
  expect(await saveShopInfoAction({ ...shop, title: "" })).toMatchObject({
    success: false,
  });
  expect(auth.updateTag).not.toHaveBeenCalled();
  expect(auth.revalidate).not.toHaveBeenCalled();
});
it("публичный DTO преобразует shop-путь в URL, сохраняя seed и контакты", async () => {
  vi.stubEnv("SUPABASE_URL", "https://storage.example.test");
  vi.stubEnv("SUPABASE_STORAGE_BUCKET", "timez-media");
  auth.findShop.mockResolvedValue({
    ...shop,
    images: [path, "/images/seed.png"],
  });
  expect(await getPublicShopInfo()).toEqual({
    ...shop,
    images: [
      `https://storage.example.test/storage/v1/object/public/timez-media/${path}`,
      "/images/seed.png",
    ],
  });
  expect(fetch).not.toHaveBeenCalled();
});
