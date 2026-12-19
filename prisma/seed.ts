import { pathToFileURL } from "node:url";
import { config } from "dotenv";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/server/generated/prisma/client";
import { loadSeedData, type SeedData } from "./seed-data";

export type SeedMode = "create" | "update";

class SeedError extends Error {}

export function seedConnectionString(
  mode: SeedMode,
  env: { DIRECT_URL?: string; SEED_UPDATE_TARGET?: string },
): string {
  let url: URL;
  try {
    url = new URL(env.DIRECT_URL ?? "");
  } catch {
    throw new SeedError("DIRECT_URL отсутствует или некорректен.");
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length <= 1 ||
    !url.username ||
    url.hash
  ) {
    throw new SeedError("DIRECT_URL должен быть URL подключения PostgreSQL.");
  }
  if (mode === "update") {
    const target = env.SEED_UPDATE_TARGET;
    if (!target || !/^[a-z0-9]{20}$/.test(target)) {
      throw new SeedError(
        "Задайте SEED_UPDATE_TARGET: project ref БД разработки Supabase.",
      );
    }
    const isDirect = url.hostname === `db.${target}.supabase.co`;
    const isSessionPooler =
      /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+pooler\.supabase\.com$/.test(
        url.hostname,
      ) &&
      url.username === `postgres.${target}` &&
      url.port === "5432";
    if (
      (!isDirect && !isSessionPooler) ||
      (url.port !== "" && url.port !== "5432") ||
      url.pathname !== "/postgres" ||
      [...url.searchParams.keys()].some((key) => key !== "sslmode")
    ) {
      throw new SeedError(
        "Обновление запрещено: DIRECT_URL не соответствует SEED_UPDATE_TARGET или формату прямого/session-подключения.",
      );
    }
  }
  return url.toString();
}

/** Вызывается только после полной проверки JSON; все изменения входят в одну транзакцию. */
export async function writeSeed(
  tx: Prisma.TransactionClient,
  data: SeedData,
  mode: SeedMode,
) {
  // Один seed за раз, включая режим создания; блокировка освобождается транзакцией.
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(7420915)::text`;
  const counts = {
    brands: { created: 0, updated: 0 },
    categories: { created: 0, updated: 0 },
    products: { created: 0, updated: 0 },
    photos: { created: 0, updated: 0 },
    shopInfo: { created: 0, updated: 0 },
  };
  const brands = new Map<string, string>();
  const categories = new Map<string, string>();
  for (const item of data.brands) {
    const existing = await tx.brand.findUnique({
      where: { slug: item.slug },
      select: { id: true },
    });
    const row = !existing
      ? await tx.brand.create({ data: item, select: { id: true } })
      : mode === "update"
        ? await tx.brand.update({
            where: { id: existing.id },
            data: item,
            select: { id: true },
          })
        : existing;
    if (!existing) counts.brands.created++;
    else if (mode === "update") counts.brands.updated++;
    brands.set(item.slug, row.id);
  }
  for (const item of data.categories) {
    const existing = await tx.category.findUnique({
      where: { slug: item.slug },
      select: { id: true },
    });
    const row = !existing
      ? await tx.category.create({ data: item, select: { id: true } })
      : mode === "update"
        ? await tx.category.update({
            where: { id: existing.id },
            data: item,
            select: { id: true },
          })
        : existing;
    if (!existing) counts.categories.created++;
    else if (mode === "update") counts.categories.updated++;
    categories.set(item.slug, row.id);
  }
  for (const item of data.products) {
    const { brandSlug, categorySlug, photos, price, ...fields } = item;
    const brandId = brands.get(brandSlug);
    const categoryId = categories.get(categorySlug);
    if (!brandId || !categoryId)
      throw new SeedError("Не удалось сопоставить справочники.");
    const existing = await tx.product.findUnique({
      where: { id: item.id },
      select: { slug: true },
    });
    if (existing && existing.slug !== item.slug) {
      throw new SeedError(
        "Slug существующего товара отличается от JSON; seed отменён.",
      );
    }
    const product = {
      ...fields,
      brandId,
      categoryId,
      price: new Prisma.Decimal(price),
    };
    if (!existing) {
      await tx.product.create({ data: product, select: { id: true } });
      counts.products.created++;
    } else if (mode === "update") {
      await tx.product.update({
        where: { id: item.id },
        data: product,
        select: { id: true },
      });
      counts.products.updated++;
    }
    for (const photo of photos) {
      const where = {
        productId_position: { productId: item.id, position: photo.position },
      };
      const found = await tx.productPhoto.findUnique({
        where,
        select: { id: true },
      });
      if (!found) {
        await tx.productPhoto.create({
          data: { productId: item.id, ...photo },
          select: { id: true },
        });
        counts.photos.created++;
      } else if (mode === "update") {
        await tx.productPhoto.update({
          where,
          data: { path: photo.path },
          select: { id: true },
        });
        counts.photos.updated++;
      }
    }
  }
  const shop = await tx.shopInfo.findUnique({
    where: { id: 1 },
    select: { id: true },
  });
  if (!shop) {
    await tx.shopInfo.create({
      data: { id: 1, ...data.shopInfo },
      select: { id: true },
    });
    counts.shopInfo.created++;
  } else if (mode === "update") {
    await tx.shopInfo.update({
      where: { id: 1 },
      data: data.shopInfo,
      select: { id: true },
    });
    counts.shopInfo.updated++;
  }
  return counts;
}

export async function withSeedClient<T>(
  connectionString: string,
  run: (client: PrismaClient) => Promise<T>,
): Promise<T> {
  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 10_000,
  });
  const onPoolError = () => {
    console.error("Ошибка соединения seed.");
  };
  pool.on("error", onPoolError);
  let client: PrismaClient | undefined;
  try {
    // Внешним пулом владеет CLI: закрывается даже при ошибке конструктора/подключения.
    client = new PrismaClient({
      adapter: new PrismaPg(pool, { onPoolError }),
      log: [],
    });
    return await run(client);
  } finally {
    try {
      await client?.$disconnect();
    } finally {
      await pool.end();
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--update")) {
    throw new SeedError(
      "Допустим только аргумент --update; без аргументов — создание недостающих записей.",
    );
  }
  const mode: SeedMode = args[0] === "--update" ? "update" : "create";
  config({ quiet: true });
  const connectionString = seedConnectionString(mode, {
    DIRECT_URL: process.env.DIRECT_URL,
    SEED_UPDATE_TARGET: process.env.SEED_UPDATE_TARGET,
  });
  const data = await loadSeedData();
  const counts = await withSeedClient(connectionString, (client) =>
    client.$transaction((tx) => writeSeed(tx, data, mode), { timeout: 60_000 }),
  );
  console.info(JSON.stringify({ mode, ...counts }));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error: unknown) => {
    // Не выводим ошибки драйвера, Zod, JSON.parse, их значения и stack trace.
    console.error(
      error instanceof SeedError
        ? error.message
        : "Seed не выполнен: проверьте JSON, ограничения БД и доступность подключения.",
    );
    process.exitCode = 1;
  });
}
