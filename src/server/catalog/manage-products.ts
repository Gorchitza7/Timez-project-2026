import "server-only";
import {
  adminProductSchema,
  availabilityChangeSchema,
  cancelImagesSchema,
  productFieldErrors,
  productIdSchema,
  type AdminProduct,
  type AdminProductData,
  type AdminProductListItem,
  type ProductActionResult,
  type ProductReferences,
} from "@/lib/validation/admin-product";
import { productImagePathSchema } from "@/lib/validation/storage";
import { productSlug } from "@/lib/slug";
import { CATALOG_PAGE_SIZE } from "@/lib/constants";
import { getDb } from "@/server/db";
import { Prisma } from "@/server/generated/prisma/client";
import {
  getProductImageUrl,
  ImageStorageError,
  verifyUploadedImage,
} from "@/server/integrations/storage";
import {
  assertImagesUnattached,
  cleanupDetachedImages,
  cleanupNewImages,
  lockImagePaths,
} from "./product-images";

const select = {
  id: true,
  slug: true,
  name: true,
  brandId: true,
  categoryId: true,
  price: true,
  availability: true,
  description: true,
  characteristics: true,
  brand: { select: { name: true } },
  category: { select: { name: true } },
  photos: {
    select: { id: true, path: true, position: true },
    orderBy: { position: "asc" },
  },
} satisfies Prisma.ProductSelect;

function dto(
  row: Prisma.ProductGetPayload<{ select: typeof select }>,
): AdminProduct {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brandId: row.brandId,
    categoryId: row.categoryId,
    price: row.price.toFixed(2),
    availability: row.availability,
    description: row.description,
    characteristics: adminProductSchema.shape.characteristics.parse(
      row.characteristics,
    ),
    brandName: row.brand.name,
    categoryName: row.category.name,
    photos: row.photos.map((photo) => ({
      ...photo,
      url: getProductImageUrl(photo.path),
    })),
  };
}

export async function listManagedProducts(requestedPage = 1) {
  return getDb().$transaction(
    async (tx) => {
      const where = { deletedAt: null };
      const total = await tx.product.count({ where });
      const page = Math.min(
        Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1),
        Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE)),
      );
      const rows = await tx.product.findMany({
        where,
        select: {
          id: true,
          slug: true,
          name: true,
          price: true,
          availability: true,
          brand: select.brand,
          category: select.category,
          photos: { ...select.photos, take: 1 },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * CATALOG_PAGE_SIZE,
        take: CATALOG_PAGE_SIZE,
      });
      return {
        products: rows.map((row): AdminProductListItem => ({
          id: row.id,
          slug: row.slug,
          name: row.name,
          price: row.price.toFixed(2),
          availability: row.availability,
          brandName: row.brand.name,
          categoryName: row.category.name,
          photos: row.photos.map((photo) => ({
            ...photo,
            url: getProductImageUrl(photo.path),
          })),
        })),
        total,
        page,
        pageSize: CATALOG_PAGE_SIZE,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function getManagedProduct(
  id: string,
): Promise<AdminProduct | null> {
  const row = await getDb().product.findUnique({
    where: { id, deletedAt: null },
    select,
  });
  return row ? dto(row) : null;
}

export async function getProductReferences(): Promise<ProductReferences> {
  const db = getDb();
  const [brands, categories] = await Promise.all([
    db.brand.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.category.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { brands, categories };
}

class ProductInputError extends Error {
  constructor(
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

function failure(
  error: unknown,
): Extract<ProductActionResult, { success: false }> {
  return {
    success: false,
    error: {
      message:
        error instanceof ProductInputError || error instanceof ImageStorageError
          ? error.message
          : "Не удалось сохранить изменения. Попробуйте ещё раз.",
      ...(error instanceof ProductInputError ? { fields: error.fields } : {}),
    },
  };
}

/** Из неизвестного ввода берём только канонические новые пути для компенсации. */
function newPaths(input: unknown): string[] {
  if (
    !input ||
    typeof input !== "object" ||
    !("photos" in input) ||
    !Array.isArray(input.photos)
  )
    return [];
  return [
    ...new Set(
      input.photos.flatMap((photo: unknown) => {
        if (
          !photo ||
          typeof photo !== "object" ||
          !("kind" in photo) ||
          photo.kind !== "new" ||
          !("path" in photo)
        )
          return [];
        const parsed = productImagePathSchema.safeParse(photo.path);
        return parsed.success ? [parsed.data] : [];
      }),
    ),
  ];
}

async function uniqueSlug(tx: Prisma.TransactionClient, name: string) {
  const base = productSlug(name);
  // Удалённые товары тоже резервируют slug. Один порядок для конкурентных созданий.
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`timez:slug:${base}`}, 0))`;
  const rows = await tx.product.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const used = new Set(rows.map((row) => row.slug));
  let candidate = base;
  for (let suffix = 2; used.has(candidate); suffix++)
    candidate = `${base}-${suffix}`;
  return candidate;
}

async function lockProduct(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM public."Product" WHERE "id" = ${id} FOR UPDATE`;
  const current = await tx.product.findUnique({
    where: { id, deletedAt: null },
    select: { id: true, slug: true, photos: select.photos },
  });
  if (!current)
    throw new ProductInputError("Товар удалён или не найден. Обновите список.");
  return current;
}

async function persistProduct(
  id: string | null,
  data: AdminProductData,
  paths: string[],
) {
  return getDb().$transaction(
    async (tx) => {
      const current = id ? await lockProduct(tx, id) : null;
      const slug = current?.slug ?? (await uniqueSlug(tx, data.name));
      const [brand, category] = await Promise.all([
        tx.brand.findUnique({
          where: { id: data.brandId },
          select: { id: true },
        }),
        tx.category.findUnique({
          where: { id: data.categoryId },
          select: { id: true },
        }),
      ]);
      if (!brand || !category)
        throw new ProductInputError("Проверьте поля формы.", {
          ...(!brand ? { brandId: "Бренд не найден." } : {}),
          ...(!category ? { categoryId: "Категория не найдена." } : {}),
        });
      const existing = new Map(
        current?.photos.map((photo) => [photo.id, photo]) ?? [],
      );
      for (const photo of data.photos) {
        if (photo.kind === "existing" && !existing.has(photo.id))
          throw new ProductInputError(
            "Фото не принадлежит товару или уже удалено.",
            { photos: "Обновите форму товара." },
          );
      }
      await lockImagePaths(tx, paths);
      await assertImagesUnattached(tx, paths);
      const { photos, ...fields } = data;
      const record = { ...fields, price: new Prisma.Decimal(fields.price) };
      const saved = current
        ? await tx.product.update({
            where: { id: current.id },
            data: record,
            select: { id: true, slug: true },
          })
        : await tx.product.create({
            data: { ...record, slug },
            select: { id: true, slug: true },
          });
      const retained = photos.flatMap((photo) =>
        photo.kind === "existing" ? [photo.id] : [],
      );
      const removed = (current?.photos ?? []).filter(
        (photo) => !retained.includes(photo.id),
      );
      if (current) {
        await tx.productPhoto.deleteMany({
          where: { productId: current.id, id: { notIn: retained } },
        });
        // Свободный положительный диапазон: ни UNIQUE, ни CHECK не нарушаются даже временно.
        const offset = Math.max(
          photos.length,
          ...current.photos.map((photo) => photo.position + 1),
        );
        if (offset + retained.length > 2_147_483_647)
          throw new ProductInputError("Не удалось изменить порядок фото.");
        for (let index = 0; index < retained.length; index++) {
          await tx.productPhoto.update({
            where: { id: retained[index] },
            data: { position: offset + index },
          });
        }
      }
      for (const [position, photo] of photos.entries()) {
        if (photo.kind === "existing")
          await tx.productPhoto.update({
            where: { id: photo.id },
            data: { position },
          });
        else
          await tx.productPhoto.create({
            data: { productId: saved.id, path: photo.path, position },
          });
      }
      return { ...saved, removed: removed.map((photo) => photo.path) };
    },
    { isolationLevel: "ReadCommitted", maxWait: 10_000, timeout: 5_000 },
  );
}

export async function saveManagedProduct(
  id: unknown,
  input: unknown,
): Promise<ProductActionResult> {
  const paths = newPaths(input);
  let rejected: Extract<ProductActionResult, { success: false }>;
  try {
    const parsed = adminProductSchema.safeParse(input);
    if (!parsed.success)
      throw new ProductInputError(
        "Проверьте поля формы.",
        productFieldErrors(parsed.error),
      );
    const productId = id === null ? null : productIdSchema.parse(id);
    await assertImagesUnattached(getDb(), paths);
    // Storage вне транзакции: max: 1 не должен блокировать весь экземпляр на сети.
    // При отказе очищаем весь набор с повторной проверкой привязки каждого пути.
    for (const path of paths)
      await verifyUploadedImage(path, { cleanupOnFailure: false });
    const saved = await persistWithRetry(productId, parsed.data, paths);
    // После commit отказ удаления не превращаем в отказ сохранения и не откатываем новые файлы.
    const cleanupFailed = await cleanupDetachedImages(saved.removed);
    return {
      success: true,
      data: { id: saved.id, slug: saved.slug, cleanupFailed },
    };
  } catch (error) {
    rejected = failure(error);
  }
  const cleanupFailed = await cleanupNewImages(paths);
  return {
    ...rejected,
    error: {
      ...rejected.error,
      cleanupFailed,
      discardedPaths: paths.filter((path) => !cleanupFailed.includes(path)),
    },
  };
}

async function persistWithRetry(
  id: string | null,
  data: AdminProductData,
  paths: string[],
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await persistProduct(id, data, paths);
    } catch (error) {
      // Разные основы slug могут пересечься с суффиксами друг друга.
      if (
        attempt >= 2 ||
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        !["P2002", "P2034"].includes(error.code)
      )
        throw error;
    }
  }
}

export async function changeManagedAvailability(
  input: unknown,
): Promise<ProductActionResult> {
  try {
    const data = availabilityChangeSchema.parse(input);
    const saved = await getDb().$transaction(async (tx) => {
      await lockProduct(tx, data.id);
      return tx.product.update({
        where: { id: data.id },
        data: { availability: data.availability },
        select: { id: true, slug: true },
      });
    });
    return { success: true, data: { ...saved, cleanupFailed: [] } };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteManagedProduct(
  input: unknown,
): Promise<ProductActionResult> {
  try {
    const id = productIdSchema.parse(input);
    const saved = await getDb().$transaction(async (tx) => {
      await lockProduct(tx, id);
      return tx.product.update({
        where: { id },
        data: { deletedAt: new Date() },
        select: { id: true, slug: true },
      });
    });
    return { success: true, data: { ...saved, cleanupFailed: [] } };
  } catch (error) {
    return failure(error);
  }
}

export async function cancelProductImages(
  input: unknown,
): Promise<ProductActionResult<{ cleanupFailed: string[] }>> {
  const parsed = cancelImagesSchema.safeParse(input);
  if (!parsed.success)
    return failure(new ProductInputError("Некорректный список файлов."));
  return {
    success: true,
    data: { cleanupFailed: await cleanupNewImages(parsed.data) },
  };
}
