import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import type { FullConfig } from "@playwright/test";
import { z } from "zod";
import { withSeedClient } from "../../prisma/seed";
import {
  orderRequestSchema,
  type OrderRequest,
} from "../../src/lib/validation/order";
import { cartItemsSchema } from "../../src/lib/validation/cart";
import { scenario8ConnectionString } from "./database";

const uuid = z.uuid({ version: "v4" });
const root = fileURLToPath(new URL("../../", import.meta.url));
export const orderMarker = (runId: string) => `TIMEZ E2E ${uuid.parse(runId)}`;

/** Никаких попыток отправить заявку, если нельзя доказать безопасный запуск. */
export function assertOrdersTestServer(
  config: Pick<FullConfig, "webServer">,
  env: Record<string, string | undefined>,
): void {
  const server = config.webServer;
  if (
    !server ||
    server.reuseExistingServer !== false ||
    server.env?.TELEGRAM_BOT_TOKEN !== "" ||
    server.env?.TELEGRAM_CHAT_ID !== "" ||
    server.command !== "npm run dev -- --hostname 127.0.0.1 --port 3100" ||
    server.url !== "http://127.0.0.1:3100"
  ) {
    throw new Error(
      "E2E: нужен отдельный локальный сервер с reuseExistingServer: false.",
    );
  }
  // Проверяем и родителя, и фактические overrides дочернего процесса.
  const effective = { ...env, ...server.env };
  for (const source of [env, effective]) {
    if (source.TELEGRAM_BOT_TOKEN !== "" || source.TELEGRAM_CHAT_ID !== "") {
      throw new Error(
        "E2E: Telegram должен быть явно отключён пустыми переменными до запуска сервера.",
      );
    }
    scenario8ConnectionString({
      DIRECT_URL: source.DIRECT_URL,
      DATABASE_URL: source.DATABASE_URL,
      SEED_UPDATE_TARGET: source.SEED_UPDATE_TARGET,
    });
  }
  for (const field of [
    "DATABASE_URL",
    "DIRECT_URL",
    "SEED_UPDATE_TARGET",
    "TIMEZ_E2E_RUN_ID",
  ] as const) {
    if (env[field] !== effective[field])
      throw new Error(
        "E2E: окружение сервера отличается от окружения проверки БД.",
      );
  }
  uuid.parse(env.TIMEZ_E2E_RUN_ID);
}

const manifestSchema = z.strictObject({
  runId: uuid,
  key: uuid,
  items: cartItemsSchema,
  state: z.enum(["planned", "registered", "cleaned"]),
  orderId: z.int().positive().optional(),
  itemIds: z.array(z.string().min(1)).optional(),
});
type Manifest = z.infer<typeof manifestSchema>;
export function orderManifestPath(runId: string, key: string) {
  return resolve(
    root,
    ".e2e-state",
    `order-${uuid.parse(runId)}-${uuid.parse(key)}.json`,
  );
}
async function save(manifest: Manifest, exclusive = false) {
  await writeFile(
    orderManifestPath(manifest.runId, manifest.key),
    JSON.stringify(manifest, null, 2),
    { flag: exclusive ? "wx" : "w" },
  );
}
async function read(runId: string, key: string): Promise<Manifest> {
  const raw: unknown = JSON.parse(
    await readFile(orderManifestPath(runId, key), "utf8"),
  );
  const manifest = manifestSchema.parse(raw);
  if (manifest.runId !== runId || manifest.key !== key)
    throw new Error("E2E: чужой манифест заявки.");
  return manifest;
}

function connection() {
  return scenario8ConnectionString({
    DIRECT_URL: process.env.DIRECT_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    SEED_UPDATE_TARGET: process.env.SEED_UPDATE_TARGET,
  });
}

/** Вызывается ДО HTTP POST; коллизия существующего ключа запрещает отправку/очистку. */
export async function registerOrderRequest(
  runId: string,
  body: unknown,
): Promise<OrderRequest> {
  const parsed = orderRequestSchema.safeParse(body);
  if (!parsed.success)
    throw new Error("E2E: неверный контракт тестовой заявки.");
  const input = parsed.data;
  if (
    input.name !== "Тестовый покупатель" ||
    input.phone !== "+380671234567" ||
    input.city !== "Киев" ||
    input.contactMethod !== "TELEGRAM" ||
    input.email ||
    input.comment !== orderMarker(runId)
  ) {
    throw new Error(
      "E2E: разрешены только синтетические данные текущего запуска.",
    );
  }
  const direct = connection();
  const manifest: Manifest = {
    runId,
    key: uuid.parse(input.idempotencyKey),
    items: input.items,
    state: "planned",
  };
  await mkdir(resolve(root, ".e2e-state"), { recursive: true });
  await save(manifest, true);
  let exists: boolean;
  try {
    exists = await withSeedClient(direct, async (db) =>
      Boolean(
        await db.order.findUnique({
          where: { idempotencyKey: manifest.key },
          select: { id: true },
        }),
      ),
    );
  } catch {
    throw new Error(
      "E2E: не удалось проверить отсутствие ключа; отправка запрещена.",
    );
  }
  if (exists)
    throw new Error("E2E: ключ уже существует; отправка и очистка запрещены.");
  await save({ ...manifest, state: "registered" });
  return input;
}

export async function readTestOrder(runId: string, key: string) {
  const manifest = await read(runId, key);
  if (manifest.state !== "registered")
    throw new Error("E2E: ключ не зарегистрирован.");
  try {
    return await withSeedClient(connection(), (db) =>
      db.order.findUnique({
        where: { idempotencyKey: key },
        include: {
          items: { include: { product: { include: { brand: true } } } },
        },
      }),
    );
  } catch {
    throw new Error("E2E: не удалось прочитать тестовую заявку.");
  }
}

/** Вызывать после завершения всех HTTP-попыток с этим ключом. */
export async function cleanupTestOrder(
  runId: string,
  key: string,
): Promise<void> {
  const manifest = await read(runId, key);
  if (manifest.state === "cleaned") return;
  if (manifest.state !== "registered")
    throw new Error("E2E: planned не разрешает удаление заявки.");
  const direct = connection();
  try {
    await withSeedClient(direct, (db) =>
      db.$transaction(
        async (tx) => {
          const order = await tx.order.findUnique({
            where: { idempotencyKey: key },
            include: { items: true },
          });
          // При неизвестном исходе запроса не выдаём отсутствие строки за успешную очистку.
          if (!order) {
            if (
              manifest.orderId &&
              manifest.itemIds &&
              !(await tx.order.findUnique({
                where: { id: manifest.orderId },
                select: { id: true },
              })) &&
              (await tx.orderItem.count({
                where: { id: { in: manifest.itemIds } },
              })) === 0
            )
              return;
            throw new Error("Order outcome unknown");
          }
          const expected = new Map(
            manifest.items.map((item) => [item.productId, item.quantity]),
          );
          if (
            order.name !== "Тестовый покупатель" ||
            order.phone !== "+380671234567" ||
            order.city !== "Киев" ||
            order.contactMethod !== "TELEGRAM" ||
            order.email !== null ||
            order.comment !== orderMarker(runId) ||
            order.status !== "NEW" ||
            order.items.length !== expected.size ||
            order.items.some(
              (item) =>
                !item.productId ||
                item.quantity !== expected.get(item.productId),
            )
          ) {
            throw new Error("Order ownership mismatch");
          }
          const itemIds = order.items.map((item) => item.id);
          if (
            (manifest.orderId && manifest.orderId !== order.id) ||
            (manifest.itemIds &&
              JSON.stringify([...manifest.itemIds].sort()) !==
                JSON.stringify([...itemIds].sort()))
          ) {
            throw new Error("Manifest IDs mismatch");
          }
          // До удаления сохраняем точные ID: повтор после commit и сбоя записи cleaned безопасен.
          manifest.orderId = order.id;
          manifest.itemIds = itemIds;
          await save(manifest);
          const deletedItems = await tx.orderItem.deleteMany({
            where: { id: { in: itemIds }, orderId: order.id },
          });
          if (deletedItems.count !== itemIds.length)
            throw new Error("Incomplete item cleanup");
          await tx.order.delete({
            where: { id: order.id, idempotencyKey: key },
          });
        },
        { isolationLevel: "Serializable", maxWait: 10_000, timeout: 30_000 },
      ),
    );
  } catch {
    throw new Error(
      "E2E: очистка заявки не завершена; манифест сохранён. Проверьте точный ключ, владение и доступность БД.",
    );
  }
  await save({ ...manifest, state: "cleaned" });
}
