import { beforeEach, expect, it, vi } from "vitest";
import {
  getMenuProducts,
  getPopularProducts,
  getProductBySlug,
  getProductsForCart,
  getSimilarProducts,
  listProducts,
} from "@/server/catalog/products";
import { db, resetCatalogSource, source } from "../support/catalog-db";
import { imagePath, setupStorageMock, storageOrigin } from "../support/storage";

vi.mock("@/server/db", () => ({ getDb: () => db }));
beforeEach(() => {
  resetCatalogSource();
  setupStorageMock();
});

it("DTO каталога, меню и корзины получают публичный URL; в источнике остаётся путь", async () => {
  for (const product of source.products)
    product.photos = [{ path: imagePath, position: 0 }];
  const product = source.products[0];
  const expected = `${storageOrigin}/storage/v1/object/public/timez-media/${imagePath}`;
  expect((await listProducts()).products[0].photos[0].path).toBe(expected);
  expect((await getProductBySlug(product.slug))?.photos[0].path).toBe(expected);
  expect((await getPopularProducts())[0].photos[0].path).toBe(expected);
  expect((await getMenuProducts())[0].photos[0].path).toBe(expected);
  expect((await getSimilarProducts(product.slug))[0].photos[0].path).toBe(
    expected,
  );
  expect((await getProductsForCart([product.id]))[0].imageSrc).toBe(expected);
  expect(product.photos[0].path).toBe(imagePath);
  expect(fetch).not.toHaveBeenCalled();
});
it("старые /images продолжают работать без настройки Storage", async () => {
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  const product = source.products[0];
  expect((await getProductBySlug(product.slug))?.photos).toEqual(
    product.photos,
  );
  expect((await getProductsForCart([product.id]))[0].imageSrc).toBe(
    product.photos[0].path,
  );
});
