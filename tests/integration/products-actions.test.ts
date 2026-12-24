import { beforeEach, expect, it, vi } from "vitest";
import {
  managedDb,
  managedSource,
  resetManagedSource,
} from "../support/manage-products-db";

const auth = vi.hoisted(() => ({
  hasCookie: true,
  session: { adminId: "synthetic-admin", sessionVersion: 1 } as unknown,
  findUnique: vi.fn(),
  destroy: vi.fn(),
  revalidate: vi.fn(),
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
vi.mock("next/cache", () => ({ revalidatePath: auth.revalidate }));
vi.mock("@/server/auth/session", () => ({
  getAdminSession: async () => auth.session,
  destroyAdminSession: auth.destroy,
}));
vi.mock("@/server/db", () => ({
  getDb: () => ({ ...managedDb, admin: { findUnique: auth.findUnique } }),
}));

import {
  saveProductAction,
  changeAvailabilityAction,
  deleteProductAction,
  cancelProductImagesAction,
} from "@/actions/products";
import ProductsPage from "@/app/manage-store/(panel)/products/page";
import NewProductPage from "@/app/manage-store/(panel)/products/new/page";
import EditProductPage from "@/app/manage-store/(panel)/products/[id]/page";
import ManageAboutPage from "@/app/manage-store/(panel)/about/page";

beforeEach(() => {
  resetManagedSource();
  auth.hasCookie = true;
  auth.session = { adminId: "synthetic-admin", sessionVersion: 1 };
  auth.findUnique
    .mockReset()
    .mockResolvedValue({ id: "synthetic-admin", sessionVersion: 1 });
  auth.destroy.mockReset();
  auth.revalidate.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Network forbidden");
    }),
  );
});

const actions = [
  () => saveProductAction(null, {}),
  () => changeAvailabilityAction({ id: "p1", availability: "IN_STOCK" }),
  () => deleteProductAction("p1"),
  () =>
    cancelProductImagesAction([
      "products/12345678-1234-4234-8234-123456789abc.png",
    ]),
];
it("каждая новая страница и каждый Action без сессии отклоняются до чтения/записи товаров и Storage", async () => {
  auth.hasCookie = false;
  for (const invoke of [
    ...actions,
    () => ProductsPage({ searchParams: Promise.resolve({}) }),
    () => NewProductPage(),
    () => EditProductPage({ params: Promise.resolve({ id: "p1" }) }),
    () => ManageAboutPage(),
  ])
    await expect(invoke()).rejects.toThrow("redirect:/manage-store");
  expect(managedDb.$transaction).not.toHaveBeenCalled();
  expect(managedDb.product.findUnique).not.toHaveBeenCalled();
  expect(auth.findUnique).not.toHaveBeenCalled();
  expect(auth.revalidate).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
it.each(["damaged", "revoked", "deleted"])(
  "Actions повторно проверяют сессию %s",
  async (kind) => {
    if (kind === "damaged") auth.session = null;
    if (kind === "revoked")
      auth.findUnique.mockResolvedValue({
        id: "synthetic-admin",
        sessionVersion: 2,
      });
    if (kind === "deleted") auth.findUnique.mockResolvedValue(null);
    for (const invoke of actions)
      await expect(invoke()).rejects.toThrow("redirect:/manage-store");
    expect(auth.destroy).toHaveBeenCalledTimes(actions.length);
    expect(managedDb.$transaction).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);
it("после commit Actions обновляют панель и публичные страницы, отказ не сбрасывает кэш", async () => {
  const result = await saveProductAction(null, {
    name: "Товар",
    brandId: "b1",
    categoryId: "c1",
    price: "20",
    availability: "IN_STOCK",
    description: "",
    characteristics: [],
    photos: [],
  });
  expect(result.success).toBe(true);
  expect(auth.revalidate.mock.calls).toEqual([
    ["/manage-store", "layout"],
    ["/(public)", "layout"],
  ]);
  auth.revalidate.mockClear();
  expect(await saveProductAction(null, {})).toMatchObject({ success: false });
  expect(auth.revalidate).not.toHaveBeenCalled();
  const id = managedSource.products[0].id;
  expect(
    await changeAvailabilityAction({ id, availability: "ON_ORDER" }),
  ).toMatchObject({ success: true });
  expect(await deleteProductAction(id)).toMatchObject({ success: true });
  expect(auth.revalidate).toHaveBeenCalledTimes(4);
});
