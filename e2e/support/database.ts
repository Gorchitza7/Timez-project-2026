import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { seedConnectionString, withSeedClient } from "../../prisma/seed";
import { Prisma } from "../../src/server/generated/prisma/client";

interface DatabaseEnvironment {
  DIRECT_URL?: string;
  DATABASE_URL?: string;
  SEED_UPDATE_TARGET?: string;
}

/** Защита seed для DIRECT_URL и проверка pooler приложения того же проекта. */
export function scenario8ConnectionString(env: DatabaseEnvironment): string {
  const direct = seedConnectionString("update", env);
  let application: URL;
  try {
    application = new URL(env.DATABASE_URL ?? "");
  } catch {
    throw new Error("E2E: DATABASE_URL отсутствует или некорректен.");
  }
  // Только названия нарушенных условий, без значений URL и ошибок драйвера.
  const checks = {
    "протокол PostgreSQL": ["postgres:", "postgresql:"].includes(
      application.protocol,
    ),
    "хост transaction pooler":
      /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+pooler\.supabase\.com$/.test(
        application.hostname,
      ),
    "пользователь postgres.<SEED_UPDATE_TARGET>":
      application.username === `postgres.${env.SEED_UPDATE_TARGET}`,
    "порт 6543": application.port === "6543",
    "база postgres": application.pathname === "/postgres",
    "параметры URL (разрешены только sslmode и pgbouncer)": [
      ...application.searchParams.keys(),
    ].every((key) => key === "sslmode" || key === "pgbouncer"),
    "отсутствие фрагмента": !application.hash,
  };
  const failed = Object.entries(checks)
    .filter(([, valid]) => !valid)
    .map(([condition]) => condition);
  if (failed.length > 0)
    throw new Error(
      `E2E: DATABASE_URL не прошёл проверку: ${failed.join(", ")}.`,
    );
  try {
    // После строгой проверки порта переиспользуем остальные ограничения seed.
    // Меняется только копия URL для проверки; DIRECT_URL проверен без изменений.
    application.port = "5432";
    // adapter-pg 7.10.1 передаёт URL в pg 8.23.1, где pgbouncer не используется.
    // Убираем известный параметр только из копии для строгой проверки seed.
    application.searchParams.delete("pgbouncer");
    seedConnectionString("update", {
      DIRECT_URL: application.toString(),
      SEED_UPDATE_TARGET: env.SEED_UPDATE_TARGET,
    });
  } catch {
    throw new Error(
      "E2E: DATABASE_URL не соответствует SEED_UPDATE_TARGET или разрешённому формату.",
    );
  }
  return direct;
}

export function scenario8Fixture(runId: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      runId,
    )
  ) {
    throw new Error("E2E: некорректный идентификатор запуска.");
  }
  const prefix = `zz-e2e-${runId}`;
  return {
    runId,
    brand: {
      id: `${prefix}-brand`,
      slug: `${prefix}-brand`,
      name: `E2E ${runId}`,
      imagePath: null,
      showOnBrandsPage: false,
    },
    category: {
      id: `${prefix}-category`,
      slug: `${prefix}-category`,
      name: `E2E ${runId}`,
    },
    products: [
      {
        id: `${prefix}-sold`,
        slug: `${prefix}-sold`,
        name: "E2E Нет в наличии",
        availability: "OUT_OF_STOCK",
        deletedAt: null,
      },
      {
        id: `${prefix}-deleted`,
        slug: `${prefix}-deleted`,
        name: "E2E Удалённый",
        availability: "IN_STOCK",
        deletedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      {
        id: `${prefix}-available`,
        slug: `${prefix}-available`,
        name: "E2E Доступный",
        availability: "IN_STOCK",
        deletedAt: null,
      },
    ] as const,
  };
}

export function currentScenario8Fixture() {
  return scenario8Fixture(process.env.TIMEZ_E2E_RUN_ID ?? "");
}

const root = fileURLToPath(new URL("../../", import.meta.url));
export function scenario8ManifestPath(runId: string) {
  scenario8Fixture(runId);
  return resolve(root, ".e2e-state", `scenario8-${runId}.json`);
}

type Manifest = { runId: string; state: "planned" | "ready" | "cleaned" };

async function saveManifest(manifest: Manifest, exclusive = false) {
  await writeFile(
    scenario8ManifestPath(manifest.runId),
    JSON.stringify(manifest, null, 2),
    { flag: exclusive ? "wx" : "w" },
  );
}

async function readManifest(runId: string): Promise<Manifest | null> {
  let raw: string;
  try {
    raw = await readFile(scenario8ManifestPath(runId), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return null;
    throw error;
  }
  const value: unknown = JSON.parse(raw);
  if (
    !value ||
    typeof value !== "object" ||
    !("runId" in value) ||
    value.runId !== runId ||
    !("state" in value) ||
    !["planned", "ready", "cleaned"].includes(String(value.state))
  ) {
    throw new Error("E2E: неверный манифест владения тестовыми данными.");
  }
  return value as Manifest;
}

export async function prepareScenario8() {
  const fixture = currentScenario8Fixture();
  const connection = scenario8ConnectionString({
    DIRECT_URL: process.env.DIRECT_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    SEED_UPDATE_TARGET: process.env.SEED_UPDATE_TARGET,
  });
  await mkdir(resolve(root, ".e2e-state"), { recursive: true });
  // Только новый манифест. Коллизия ID/slug в БД приводит к rollback, без upsert.
  await saveManifest({ runId: fixture.runId, state: "planned" }, true);
  try {
    await withSeedClient(connection, (client) =>
      client.$transaction(
        async (tx) => {
          await tx.brand.create({ data: fixture.brand });
          await tx.category.create({ data: fixture.category });
          await tx.product.createMany({
            data: fixture.products.map((product) => ({
              ...product,
              brandId: fixture.brand.id,
              categoryId: fixture.category.id,
              price: new Prisma.Decimal("123.45"),
              description: "Только E2E-сценарий 8",
              characteristics: [],
            })),
          });
        },
        { timeout: 30_000, maxWait: 10_000 },
      ),
    );
  } catch {
    throw new Error(
      "E2E: подготовка сценария 8 не завершена. Существующие записи не обновлялись; манифест planned требует проверки владельцем при неизвестном результате commit.",
    );
  }
  // Разрешение очистки появляется только после успешного commit.
  await saveManifest({ runId: fixture.runId, state: "ready" });
}

export async function requireScenario8Ready() {
  const fixture = currentScenario8Fixture();
  if ((await readManifest(fixture.runId))?.state !== "ready")
    throw new Error("E2E: данные сценария 8 не подготовлены.");
  return fixture;
}

export async function cleanupScenario8() {
  const fixture = currentScenario8Fixture();
  const manifest = await readManifest(fixture.runId);
  if (!manifest || manifest.state === "cleaned") return;
  if (manifest.state !== "ready")
    throw new Error(
      "E2E: манифест planned — автоматическое удаление запрещено; требуется проверка владельца.",
    );
  const connection = scenario8ConnectionString({
    DIRECT_URL: process.env.DIRECT_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    SEED_UPDATE_TARGET: process.env.SEED_UPDATE_TARGET,
  });
  const ids = fixture.products.map((product) => product.id);
  try {
    await withSeedClient(connection, (client) =>
      client.$transaction(
        async (tx) => {
          const brand = await tx.brand.findUnique({
            where: { id: fixture.brand.id },
          });
          const category = await tx.category.findUnique({
            where: { id: fixture.category.id },
          });
          const products = await tx.product.findMany({
            where: { id: { in: ids } },
            select: { id: true, slug: true, brandId: true, categoryId: true },
          });
          // Повторная очистка после commit и сбоя записи манифеста безопасна.
          if (!brand && !category && products.length === 0) return;
          if (
            brand?.slug !== fixture.brand.slug ||
            brand.showOnBrandsPage !== false ||
            category?.slug !== fixture.category.slug ||
            products.length !== ids.length ||
            products.some(
              (p) =>
                p.slug !== p.id ||
                p.brandId !== fixture.brand.id ||
                p.categoryId !== fixture.category.id,
            )
          ) {
            throw new Error("Ownership mismatch");
          }
          if (
            (await tx.orderItem.count({
              where: { productId: { in: ids } },
            })) !== 0 ||
            (await tx.productPhoto.count({
              where: { productId: { in: ids } },
            })) !== 0
          ) {
            throw new Error("Fixture acquired external references");
          }
          const removed = await tx.product.deleteMany({
            where: {
              id: { in: ids },
              brandId: fixture.brand.id,
              categoryId: fixture.category.id,
            },
          });
          if (removed.count !== ids.length)
            throw new Error("Incomplete cleanup");
          // Restrict FK не позволит удалить справочник с чужими товарами: вся очистка откатится.
          await tx.category.delete({
            where: { id: fixture.category.id, slug: fixture.category.slug },
          });
          await tx.brand.delete({
            where: {
              id: fixture.brand.id,
              slug: fixture.brand.slug,
              showOnBrandsPage: false,
            },
          });
        },
        { isolationLevel: "Serializable", timeout: 30_000, maxWait: 10_000 },
      ),
    );
  } catch {
    throw new Error(
      "E2E: очистка сценария 8 не завершена. Удаление ограничено точными ID из манифеста; проверьте доступность БД, владение записями и ссылки на них.",
    );
  }
  await saveManifest({ runId: fixture.runId, state: "cleaned" });
}
