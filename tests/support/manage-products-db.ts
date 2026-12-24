import { vi } from "vitest";
import { Prisma } from "@/server/generated/prisma/client";
import type { Availability } from "@/lib/constants";

interface Row {
  id: string;
  slug: string;
  name: string;
  brandId: string;
  categoryId: string;
  price: string;
  availability: Availability;
  description: string;
  characteristics: { name: string; value: string }[];
  deletedAt: Date | null;
  createdAt: Date;
}
interface Photo {
  id: string;
  productId: string;
  path: string;
  position: number;
}
export const managedSource = {
  products: [] as Row[],
  photos: [] as Photo[],
  orderItems: [
    { productId: "p1", name: "Снимок", price: "100.00", quantity: 1 },
  ],
  failPhotoWrite: 0,
  photoWrites: 0,
  sequence: 0,
  failCommit: false,
  uniqueConflicts: 0,
  transactionDepth: 0,
};
export function resetManagedSource() {
  managedSource.products = [];
  managedSource.photos = [];
  managedSource.failPhotoWrite = 0;
  managedSource.photoWrites = 0;
  managedSource.sequence = 0;
  managedSource.failCommit = false;
  managedSource.uniqueConflicts = 0;
  managedSource.transactionDepth = 0;
}

function matches(row: Row, where: Prisma.ProductWhereInput = {}): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === "deletedAt" && value === null) return row.deletedAt === null;
    if (key === "id") {
      if (typeof value === "string") return row.id === value;
      const filter = value as { in?: string[]; not?: string };
      if (filter.in) return filter.in.includes(row.id);
      if (filter.not) return row.id !== filter.not;
    }
    if (key === "slug") {
      if (typeof value === "string") return row.slug === value;
      const filter = value as { startsWith?: string };
      if (filter.startsWith) return row.slug.startsWith(filter.startsWith);
    }
    if (key === "availability") {
      if (typeof value === "string") return row.availability === value;
      return (value as { in: string[] }).in.includes(row.availability);
    }
    if (key === "categoryId" || key === "brandId") return row[key] === value;
    throw new Error(`Unsupported managed filter: ${key}`);
  });
}
function selectFields(
  value: Record<string, unknown>,
  select: unknown,
): Record<string, unknown> {
  if (!select || typeof select !== "object")
    throw new Error("Explicit select required");
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, option]) => option)
      .map(([key, option]) => {
        if (!(key in value)) throw new Error(`Unknown selected field ${key}`);
        if (option === true) return [key, value[key]];
        const nested = option as {
          select: unknown;
          orderBy?: { position: string };
          take?: number;
        };
        if (Array.isArray(value[key])) {
          if (key !== "photos" || nested.orderBy?.position !== "asc")
            throw new Error("Expected ordered photos");
          return [
            key,
            (value[key] as Photo[])
              .toSorted((a, b) => a.position - b.position)
              .slice(0, nested.take)
              .map((photo) => selectFields({ ...photo }, nested.select)),
          ];
        }
        return [
          key,
          selectFields(value[key] as Record<string, unknown>, nested.select),
        ];
      }),
  );
}
function project(row: Row, select: unknown) {
  return selectFields(
    {
      ...row,
      price: new Prisma.Decimal(row.price),
      brand: {
        id: "b1",
        name: "Тестовый бренд",
        slug: "test-brand",
        imagePath: null,
        showOnBrandsPage: true,
      },
      category: { id: "c1", name: "Тестовая категория", slug: "test-category" },
      photos: managedSource.photos.filter(
        (photo) => photo.productId === row.id,
      ),
    },
    select,
  );
}
function checkPhotos(photos: Photo[]) {
  const keys = photos.map((photo) => `${photo.productId}:${photo.position}`);
  if (new Set(keys).size !== keys.length)
    throw new Error("UNIQUE(productId, position)");
  if (
    photos.some(
      (photo) => !Number.isInteger(photo.position) || photo.position < 0,
    )
  )
    throw new Error("CHECK(position >= 0)");
}
function checkWrite() {
  managedSource.photoWrites++;
  if (managedSource.photoWrites === managedSource.failPhotoWrite)
    throw new Error("Synthetic photo write failure");
}
const product = {
  count: vi.fn(
    async ({ where }: Prisma.ProductCountArgs) =>
      managedSource.products.filter((row) => matches(row, where)).length,
  ),
  findUnique: vi.fn(async ({ where, select }: Prisma.ProductFindUniqueArgs) => {
    const row = managedSource.products.find((item) => matches(item, where));
    return row ? project(row, select) : null;
  }),
  findMany: vi.fn(
    async ({
      where,
      select,
      skip = 0,
      take,
      orderBy,
    }: Prisma.ProductFindManyArgs) => {
      let rows = managedSource.products.filter((row) => matches(row, where));
      const ordering = Array.isArray(orderBy)
        ? orderBy
        : orderBy
          ? [orderBy]
          : [];
      rows = rows.toSorted((a, b) => {
        for (const entry of ordering)
          for (const [key, direction] of Object.entries(entry)) {
            if (!["id", "createdAt", "price"].includes(key))
              throw new Error("Unsupported order");
            const left = a[key as "id" | "createdAt" | "price"],
              right = b[key as "id" | "createdAt" | "price"];
            const result = left < right ? -1 : left > right ? 1 : 0;
            if (result) return direction === "desc" ? -result : result;
          }
        return 0;
      });
      return rows
        .slice(skip, take === undefined ? undefined : skip + take)
        .map((row) => project(row, select));
    },
  ),
  create: vi.fn(
    async ({
      data,
      select,
    }: {
      data: Omit<Row, "id" | "deletedAt" | "createdAt" | "price"> & {
        price: Prisma.Decimal;
      };
      select: unknown;
    }) => {
      if (managedSource.uniqueConflicts > 0) {
        managedSource.uniqueConflicts--;
        throw new Prisma.PrismaClientKnownRequestError("Synthetic conflict", {
          code: "P2002",
          clientVersion: "7.10.1",
        });
      }
      if (managedSource.products.some((row) => row.slug === data.slug))
        throw new Error("UNIQUE(slug)");
      const row: Row = {
        ...data,
        price: data.price.toFixed(2),
        id: `p${++managedSource.sequence}`,
        deletedAt: null,
        createdAt: new Date(),
      };
      managedSource.products.push(row);
      return project(row, select);
    },
  ),
  update: vi.fn(
    async ({
      where,
      data,
      select,
    }: {
      where: { id: string };
      data: Partial<Omit<Row, "price">> & { price?: Prisma.Decimal };
      select: unknown;
    }) => {
      const row = managedSource.products.find((item) => item.id === where.id);
      if (!row) throw new Error("Missing row");
      const { price, ...fields } = data;
      Object.assign(row, fields, price ? { price: price.toFixed(2) } : {});
      return project(row, select);
    },
  ),
};
const productPhoto = {
  findFirst: vi.fn(
    async ({ where }: { where: { path: { in: string[] } } }) =>
      managedSource.photos.find((photo) =>
        where.path.in.includes(photo.path),
      ) ?? null,
  ),
  deleteMany: vi.fn(
    async ({
      where,
    }: {
      where: { productId: string; id: { notIn: string[] } };
    }) => {
      managedSource.photos = managedSource.photos.filter(
        (photo) =>
          photo.productId !== where.productId ||
          where.id.notIn.includes(photo.id),
      );
    },
  ),
  update: vi.fn(
    async ({
      where,
      data,
    }: {
      where: { id: string };
      data: { position: number };
    }) => {
      checkWrite();
      const next = managedSource.photos.map((photo) =>
        photo.id === where.id ? { ...photo, ...data } : photo,
      );
      checkPhotos(next);
      managedSource.photos = next;
    },
  ),
  create: vi.fn(async ({ data }: { data: Omit<Photo, "id"> }) => {
    checkWrite();
    const photo = { ...data, id: `photo-${++managedSource.sequence}` };
    checkPhotos([...managedSource.photos, photo]);
    managedSource.photos.push(photo);
  }),
};
const brand = {
  findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
    where.id === "b1" ? { id: "b1" } : null,
  ),
};
const category = {
  findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
    where.id === "c1" ? { id: "c1" } : null,
  ),
};
const queryRaw = vi.fn(async (sql: TemplateStringsArray) => {
  const text = sql.join("?");
  if (
    !text.includes("pg_advisory_xact_lock") &&
    !text.includes('FROM public."Product"')
  )
    throw new Error("Unexpected raw query");
  return [];
});
const transactionClient = {
  product,
  productPhoto,
  brand,
  category,
  $queryRaw: queryRaw,
};
export const managedDb = {
  ...transactionClient,
  $transaction: vi.fn(
    async <T>(
      run: (tx: typeof transactionClient) => Promise<T>,
    ): Promise<T> => {
      const before = structuredClone({
        products: managedSource.products,
        photos: managedSource.photos,
      });
      managedSource.transactionDepth++;
      try {
        const result = await run(transactionClient);
        if (
          managedSource.failCommit &&
          managedSource.products.length !== before.products.length
        )
          throw new Error("Synthetic commit failure");
        return result;
      } catch (error) {
        managedSource.products = before.products;
        managedSource.photos = before.photos;
        throw error;
      } finally {
        managedSource.transactionDepth--;
      }
    },
  ),
};
