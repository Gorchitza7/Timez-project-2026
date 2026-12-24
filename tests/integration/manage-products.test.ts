import { beforeEach, expect, it, vi } from "vitest";
import {
  managedDb,
  managedSource,
  resetManagedSource,
} from "../support/manage-products-db";
import {
  cancelProductImages,
  changeManagedAvailability,
  deleteManagedProduct,
  getManagedProduct,
  listManagedProducts,
  saveManagedProduct,
} from "@/server/catalog/manage-products";
import {
  getProductBySlug,
  getProductsForCart,
  getPopularProducts,
  getSimilarProducts,
  listProducts,
} from "@/server/catalog/products";
import {
  cleanupDetachedImages,
  deleteUnattachedImage,
  verifyUnattachedImage,
} from "@/server/catalog/product-images";
import type { AdminProductInput } from "@/lib/validation/admin-product";

const storage = vi.hoisted(() => ({
  verify: vi.fn(),
  cleanup: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/server/db", () => ({ getDb: () => managedDb }));
vi.mock("@/server/integrations/storage", async (original) => {
  const actual =
    await original<typeof import("@/server/integrations/storage")>();
  return {
    ...actual,
    verifyUploadedImage: (...args: unknown[]) => {
      expect(managedSource.transactionDepth).toBe(0);
      return storage.verify(...args);
    },
    cleanupProductImage: (...args: unknown[]) => {
      expect(managedSource.transactionDepth).toBe(0);
      return storage.cleanup(...args);
    },
    deleteProductImage: (...args: unknown[]) => {
      expect(managedSource.transactionDepth).toBe(0);
      return storage.delete(...args);
    },
    getProductImageUrl: (path: string) =>
      path.startsWith("/") ? path : `https://synthetic.test/${path}`,
  };
});
const first = "products/12345678-1234-4234-8234-123456789abc.png";
const second = "products/22345678-1234-4234-8234-123456789abc.png";
const third = "products/32345678-1234-4234-8234-123456789abc.png";
const input = (
  overrides: Partial<AdminProductInput> = {},
): AdminProductInput => ({
  name: "Часы Київ",
  brandId: "b1",
  categoryId: "c1",
  price: "100.25",
  availability: "IN_STOCK",
  description: "",
  characteristics: [],
  photos: [],
  ...overrides,
});

beforeEach(() => {
  resetManagedSource();
  storage.verify.mockReset().mockImplementation(async (path: string) => ({
    path,
    url: `https://synthetic.test/${path}`,
  }));
  storage.cleanup.mockReset().mockResolvedValue(undefined);
  storage.delete.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Network forbidden");
    }),
  );
});

async function create(overrides: Partial<AdminProductInput> = {}) {
  const result = await saveManagedProduct(null, input(overrides));
  expect(result.success).toBe(true);
  if (!result.success) throw new Error(result.error.message);
  return result.data;
}

it("создаёт товар и фото атомарно после проверки каждого файла", async () => {
  storage.verify.mockImplementation(async (path: string) => {
    expect(managedSource.products).toHaveLength(0);
    expect(managedSource.photos).toHaveLength(0);
    return { path, url: path };
  });
  const saved = await create({
    photos: [
      { kind: "new", path: first },
      { kind: "new", path: second },
    ],
  });
  expect(saved.slug).toBe("chasy-kiyiv");
  expect(managedSource.products[0].price).toBe("100.25");
  expect(
    managedSource.photos.map(({ path, position }) => ({ path, position })),
  ).toEqual([
    { path: first, position: 0 },
    { path: second, position: 1 },
  ]);
  expect(storage.verify.mock.calls.map(([path]) => path)).toEqual([
    first,
    second,
  ]);
  expect(storage.cleanup).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("уникальность slug учитывает удалённые товары; конфликт записи повторяется", async () => {
  const a = await create();
  await deleteManagedProduct(a.id);
  managedSource.uniqueConflicts = 1;
  const b = await create();
  expect(b.slug).toBe("chasy-kiyiv-2");
  const c = await create();
  expect(c.slug).toBe("chasy-kiyiv-3");
  expect(storage.cleanup).not.toHaveBeenCalled();
});

it("редактирует поля без смены slug и меняет главное/порядок без нарушения UNIQUE или CHECK", async () => {
  const saved = await create({
    photos: [
      { kind: "new", path: first },
      { kind: "new", path: second },
      { kind: "new", path: third },
    ],
  });
  const original = [...managedSource.photos];
  storage.verify.mockClear();
  const result = await saveManagedProduct(
    saved.id,
    input({
      name: "Новое название",
      price: "9999999999.99",
      availability: "ON_ORDER",
      photos: [original[2], original[0], original[1]].map(({ id }) => ({
        kind: "existing",
        id,
      })),
    }),
  );
  expect(result).toMatchObject({ success: true, data: { slug: saved.slug } });
  expect(
    (await getManagedProduct(saved.id))?.photos.map((photo) => photo.path),
  ).toEqual([third, first, second]);
  expect(managedSource.products[0]).toMatchObject({
    name: "Новое название",
    price: "9999999999.99",
    availability: "ON_ORDER",
  });
  expect(storage.verify).not.toHaveBeenCalled();
  expect(storage.cleanup).not.toHaveBeenCalled();
});

it("seed-фото /images/... только отвязываются: нет Storage и ошибки", async () => {
  const saved = await create();
  managedSource.photos.push({
    id: "seed-photo",
    productId: saved.id,
    position: 0,
    path: "/images/temp/seed.png",
  });
  expect(await saveManagedProduct(saved.id, input())).toMatchObject({
    success: true,
    data: { cleanupFailed: [] },
  });
  expect(managedSource.photos).toEqual([]);
  expect(storage.verify).not.toHaveBeenCalled();
  expect(storage.cleanup).not.toHaveBeenCalled();
  expect(storage.delete).not.toHaveBeenCalled();
  managedDb.$transaction.mockClear();
  expect(await cleanupDetachedImages(["/images/temp/seed.png"])).toEqual([]);
  expect(managedDb.$transaction).not.toHaveBeenCalled();
});

it("существующий Storage-файл удаляет только после commit отвязки", async () => {
  const saved = await create({ photos: [{ kind: "new", path: first }] });
  storage.cleanup.mockImplementation(async (path: string) => {
    expect(path).toBe(first);
    expect(managedSource.photos).toEqual([]);
  });
  expect(await saveManagedProduct(saved.id, input())).toMatchObject({
    success: true,
  });
  expect(storage.cleanup).toHaveBeenCalledExactlyOnceWith(first, "persistence");
});

it("при отказе записи откатывает все изменения и все новые файлы, сохраняя прежние фото", async () => {
  const saved = await create({ photos: [{ kind: "new", path: first }] });
  const before = structuredClone({
    products: managedSource.products,
    photos: managedSource.photos,
  });
  managedSource.failPhotoWrite = managedSource.photoWrites + 2;
  const result = await saveManagedProduct(
    saved.id,
    input({
      name: "Не сохранять",
      photos: [
        { kind: "new", path: second },
        { kind: "new", path: third },
      ],
    }),
  );
  expect(result).toMatchObject({
    success: false,
    error: { discardedPaths: [second, third], cleanupFailed: [] },
  });
  expect(managedSource.products).toEqual(before.products);
  expect(managedSource.photos).toEqual(before.photos);
  expect(storage.cleanup.mock.calls.map(([path]) => path)).toEqual([
    second,
    third,
  ]);
});

it("сбой commit создания также компенсирует все новые файлы", async () => {
  managedSource.failCommit = true;
  expect(
    await saveManagedProduct(
      null,
      input({
        photos: [
          { kind: "new", path: first },
          { kind: "new", path: second },
        ],
      }),
    ),
  ).toMatchObject({ success: false });
  expect(managedSource.products).toEqual([]);
  expect(managedSource.photos).toEqual([]);
  expect(storage.cleanup.mock.calls.map(([path]) => path)).toEqual([
    first,
    second,
  ]);
});

it("отказ проверки одного файла очищает весь набор, включая ещё не проверенные файлы", async () => {
  storage.verify.mockRejectedValueOnce(
    new Error("Synthetic verification failure"),
  );
  expect(
    await saveManagedProduct(
      null,
      input({
        photos: [first, second, third].map((path) => ({ kind: "new", path })),
      }),
    ),
  ).toMatchObject({ success: false });
  expect(managedSource.products).toEqual([]);
  expect(storage.cleanup.mock.calls.map(([path]) => path)).toEqual([
    first,
    second,
    third,
  ]);
});

it("ошибки полей и справочников очищают новые файлы; клиент не меняет slug", async () => {
  for (const fields of [
    { price: "0" },
    { brandId: "foreign" },
    { categoryId: "foreign" },
    { slug: "injected" },
  ]) {
    const result = await saveManagedProduct(null, {
      ...input({ photos: [{ kind: "new", path: first }] }),
      ...fields,
    });
    expect(result).toMatchObject({
      success: false,
      error: { fields: expect.any(Object), discardedPaths: [first] },
    });
  }
  expect(managedSource.products).toEqual([]);
  expect(storage.cleanup).toHaveBeenCalledTimes(4);
});

it("компенсация продолжает остальные удаления после сбоя и позволяет повторить очистку", async () => {
  storage.cleanup.mockRejectedValueOnce(new Error("Synthetic cleanup failure"));
  const result = await saveManagedProduct(
    null,
    input({
      price: "0",
      photos: [first, second].map((path) => ({ kind: "new", path })),
    }),
  );
  expect(result).toMatchObject({
    success: false,
    error: { cleanupFailed: [first], discardedPaths: [second] },
  });
  expect(storage.cleanup.mock.calls.map(([path]) => path)).toEqual([
    first,
    second,
  ]);
  expect(await cancelProductImages([first])).toEqual({
    success: true,
    data: { cleanupFailed: [] },
  });
});

it("сбой удаления прежнего файла после commit не откатывает успешно сохранённый товар", async () => {
  const saved = await create({ photos: [{ kind: "new", path: first }] });
  storage.cleanup.mockRejectedValueOnce(new Error("Synthetic cleanup failure"));
  const result = await saveManagedProduct(
    saved.id,
    input({ name: "Сохранено", photos: [{ kind: "new", path: second }] }),
  );
  expect(result).toMatchObject({
    success: true,
    data: { cleanupFailed: [first] },
  });
  expect(managedSource.products[0].name).toBe("Сохранено");
  expect(managedSource.photos.map((photo) => photo.path)).toEqual([second]);
  expect(storage.cleanup.mock.calls.map(([path]) => path)).toEqual([first]);
});

it("чужие ID/пути не принимаются; отмена и повторная отправка не удаляют привязанное фото", async () => {
  const saved = await create({ photos: [{ kind: "new", path: first }] });
  const photo = managedSource.photos[0];
  const other = await create();
  expect(
    await saveManagedProduct(
      other.id,
      input({ photos: [{ kind: "existing", id: photo.id }] }),
    ),
  ).toMatchObject({ success: false });
  expect(
    await saveManagedProduct(
      null,
      input({ photos: [{ kind: "new", path: first }] }),
    ),
  ).toMatchObject({ success: false });
  expect(await cancelProductImages([first])).toMatchObject({ success: true });
  await expect(deleteUnattachedImage(first)).rejects.toMatchObject({
    code: "IMAGE_ATTACHED",
  });
  await expect(verifyUnattachedImage(first)).rejects.toMatchObject({
    code: "IMAGE_ATTACHED",
  });
  expect(storage.cleanup).not.toHaveBeenCalled();
  expect(storage.delete).not.toHaveBeenCalled();
  expect((await getManagedProduct(saved.id))?.photos[0].path).toBe(first);
});

it("мягкое удаление и смена наличия отражаются в публичных запросах, снимок заявки неизменен", async () => {
  const saved = await create();
  const historical = structuredClone(managedSource.orderItems);
  expect(
    await changeManagedAvailability({
      id: saved.id,
      availability: "OUT_OF_STOCK",
    }),
  ).toMatchObject({ success: true });
  expect((await getProductsForCart([saved.id]))[0].availability).toBe(
    "OUT_OF_STOCK",
  );
  await saveManagedProduct(saved.id, input({ price: "200.50" }));
  expect((await getProductsForCart([saved.id]))[0].price).toBe(200.5);
  await deleteManagedProduct(saved.id);
  expect(managedSource.products).toHaveLength(1);
  expect(managedSource.products[0].deletedAt).toBeInstanceOf(Date);
  expect(await getProductBySlug(saved.slug)).toBeNull();
  expect(await getProductsForCart([saved.id])).toEqual([]);
  expect(await getPopularProducts()).toEqual([]);
  expect(await getSimilarProducts(saved.slug)).toEqual([]);
  expect((await listProducts()).total).toBe(0);
  expect((await listManagedProducts()).total).toBe(0);
  expect(
    await changeManagedAvailability({ id: saved.id, availability: "IN_STOCK" }),
  ).toMatchObject({ success: false });
  expect(managedSource.orderItems).toEqual(historical);
  expect(storage.cleanup).not.toHaveBeenCalled();
});

it("пагинация не показывает удалённые товары и корректирует пустую последнюю страницу", async () => {
  for (let index = 0; index < 14; index++)
    await create({ name: `Товар ${index}` });
  expect((await listManagedProducts()).products).toHaveLength(12);
  expect((await listManagedProducts(2)).products).toHaveLength(2);
  await deleteManagedProduct(managedSource.products[0].id);
  await deleteManagedProduct(managedSource.products[1].id);
  const page = await listManagedProducts(999);
  expect(page).toMatchObject({ total: 12, page: 1, pageSize: 12 });
  expect(
    page.products.every(
      (row) =>
        !managedSource.products.find((stored) => stored.id === row.id)
          ?.deletedAt,
    ),
  ).toBe(true);
});

it("проверяет привязку ещё раз в транзакции, если путь успела сохранить другая операция", async () => {
  const owner = await create();
  storage.verify.mockImplementationOnce(async (path: string) => {
    managedSource.photos.push({
      id: "parallel-photo",
      productId: owner.id,
      path,
      position: 0,
    });
    return { path, url: path };
  });
  const result = await saveManagedProduct(
    null,
    input({ photos: [{ kind: "new", path: first }] }),
  );
  expect(result).toMatchObject({ success: false });
  expect(managedSource.products).toHaveLength(1);
  expect(managedSource.photos[0].productId).toBe(owner.id);
  expect(storage.cleanup).not.toHaveBeenCalled();
});

it("при недоступной БД очистка не удаляет потенциально привязанный объект", async () => {
  managedDb.productPhoto.findFirst.mockRejectedValueOnce(
    new Error("Synthetic read failure"),
  );
  expect(await cancelProductImages([first])).toEqual({
    success: true,
    data: { cleanupFailed: [first] },
  });
  expect(storage.cleanup).not.toHaveBeenCalled();
  expect(storage.delete).not.toHaveBeenCalled();
});

it("мягкое удаление сохраняет фото, которые нельзя удалить через endpoint загрузок", async () => {
  const saved = await create({ photos: [{ kind: "new", path: first }] });
  await deleteManagedProduct(saved.id);
  expect(managedSource.photos).toHaveLength(1);
  await expect(deleteUnattachedImage(first)).rejects.toMatchObject({
    code: "IMAGE_ATTACHED",
  });
  expect(storage.cleanup).not.toHaveBeenCalled();
  expect(storage.delete).not.toHaveBeenCalled();
});
