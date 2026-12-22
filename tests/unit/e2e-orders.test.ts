import { beforeEach, expect, it, vi } from "vitest";
import type { FullConfig } from "@playwright/test";

const state = vi.hoisted(() => ({
  manifest: null as string | null,
  connect: vi.fn(),
  transaction: vi.fn(),
  order: { findUnique: vi.fn(), delete: vi.fn() },
  orderItem: { count: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock("node:fs/promises", () => ({
  mkdir: vi.fn(),
  writeFile: vi.fn(
    async (_path: string, content: string, options: { flag: string }) => {
      void _path;
      if (options.flag === "wx" && state.manifest !== null)
        throw new Error("exists");
      state.manifest = content;
    },
  ),
  readFile: vi.fn(async () => {
    if (!state.manifest) throw new Error("missing");
    return state.manifest;
  }),
}));
vi.mock("../../prisma/seed", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../prisma/seed")>()),
  withSeedClient: state.connect,
}));
import {
  assertOrdersTestServer,
  cleanupTestOrder,
  orderMarker,
  registerOrderRequest,
} from "../../e2e/support/orders";

const runId = "12345678-1234-4123-8123-123456789abc";
const key = "12345678-1234-4123-8123-123456789def";
const env = {
  SEED_UPDATE_TARGET: "abcdefghijklmnopqrst",
  DIRECT_URL:
    "postgresql://postgres:fixture@db.abcdefghijklmnopqrst.supabase.co:5432/postgres",
  DATABASE_URL:
    "postgresql://postgres.abcdefghijklmnopqrst:fixture@aws-0-region.pooler.supabase.com:6543/postgres",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  TIMEZ_E2E_RUN_ID: runId,
};
const server: Pick<FullConfig, "webServer"> = {
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    env: { TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "" },
  },
};
const input = {
  idempotencyKey: key,
  name: "Тестовый покупатель",
  phone: "+380671234567",
  city: "Киев",
  contactMethod: "TELEGRAM",
  consent: true,
  comment: orderMarker(runId),
  items: [{ productId: "existing-product", quantity: 2 }],
};
const row = () => ({
  ...input,
  id: 321,
  email: null,
  status: "NEW",
  items: [
    {
      id: "exact-item-id",
      orderId: 321,
      productId: "existing-product",
      quantity: 2,
    },
  ],
});
beforeEach(() => {
  vi.resetAllMocks();
  state.manifest = null;
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  state.connect.mockImplementation(
    async (
      _connection: string,
      run: (db: {
        order: typeof state.order;
        orderItem: typeof state.orderItem;
        $transaction: typeof state.transaction;
      }) => Promise<unknown>,
    ) => {
      void _connection;
      return run({
        order: state.order,
        orderItem: state.orderItem,
        $transaction: state.transaction,
      });
    },
  );
  state.transaction.mockImplementation(
    async (
      run: (tx: {
        order: typeof state.order;
        orderItem: typeof state.orderItem;
      }) => Promise<unknown>,
    ) => run(state),
  );
  state.order.findUnique.mockResolvedValue(null);
  state.orderItem.deleteMany.mockResolvedValue({ count: 1 });
  state.orderItem.count.mockResolvedValue(0);
});

it("разрешает только отдельный сервер с явно пустым Telegram и согласованными подключениями", () => {
  expect(() => assertOrdersTestServer(server, env)).not.toThrow();
  expect(() => assertOrdersTestServer({ webServer: null }, env)).toThrow();
  expect(() =>
    assertOrdersTestServer(
      { webServer: { ...server.webServer!, env: undefined } },
      env,
    ),
  ).toThrow();
  expect(() =>
    assertOrdersTestServer(
      { webServer: { ...server.webServer!, reuseExistingServer: true } },
      env,
    ),
  ).toThrow();
  expect(() =>
    assertOrdersTestServer(
      { webServer: { ...server.webServer!, command: "custom server" } },
      env,
    ),
  ).toThrow();
  expect(() =>
    assertOrdersTestServer(
      { webServer: { ...server.webServer!, url: "https://example.com" } },
      env,
    ),
  ).toThrow();
});
const serverOverrides: Record<string, string>[] = [
  { TELEGRAM_BOT_TOKEN: "123:live" },
  { TELEGRAM_CHAT_ID: "123" },
  { DIRECT_URL: `${env.DIRECT_URL}?sslmode=require` },
  { DATABASE_URL: `${env.DATABASE_URL}?sslmode=require` },
  { TIMEZ_E2E_RUN_ID: key },
];
it.each(serverOverrides)(
  "проверяет overrides среды дочернего сервера %#",
  (override) => {
    expect(() =>
      assertOrdersTestServer(
        {
          webServer: {
            ...server.webServer!,
            env: { ...server.webServer!.env, ...override },
          },
        },
        env,
      ),
    ).toThrow();
  },
);
it.each([
  { TELEGRAM_BOT_TOKEN: undefined },
  { TELEGRAM_CHAT_ID: undefined },
  { TELEGRAM_BOT_TOKEN: "123:live" },
  { TELEGRAM_CHAT_ID: "123" },
  { SEED_UPDATE_TARGET: "otherprojectabcdefgh" },
  { DATABASE_URL: env.DIRECT_URL },
  { DIRECT_URL: env.DATABASE_URL },
  { TIMEZ_E2E_RUN_ID: undefined },
])("отклоняет опасное окружение до любых подключений %#", (override) => {
  expect(() =>
    assertOrdersTestServer(server, { ...env, ...override }),
  ).toThrow();
  expect(state.connect).not.toHaveBeenCalled();
});
it("регистрирует точный ключ до POST без записи в БД и без PII в манифесте", async () => {
  expect(await registerOrderRequest(runId, input)).toEqual(input);
  expect(state.order.findUnique).toHaveBeenCalledExactlyOnceWith({
    where: { idempotencyKey: key },
    select: { id: true },
  });
  expect(JSON.parse(state.manifest ?? "null")).toEqual({
    runId,
    key,
    items: input.items,
    state: "registered",
  });
  expect(state.manifest).not.toMatch(/покупатель|380671|Киев/);
  expect(state.transaction).not.toHaveBeenCalled();
});
it.each(["exists", "lookup-error"])(
  "%s оставляет planned, не разрешает очистку",
  async (failure) => {
    if (failure === "exists")
      state.order.findUnique.mockResolvedValue({ id: 1 });
    else state.order.findUnique.mockRejectedValue(new Error("secret URL"));
    await expect(registerOrderRequest(runId, input)).rejects.toThrow();
    await expect(cleanupTestOrder(runId, key)).rejects.toThrow("planned");
    expect(state.order.delete).not.toHaveBeenCalled();
    expect(state.orderItem.deleteMany).not.toHaveBeenCalled();
  },
);
it("несинтетические данные и неверное подключение отклоняются до создания манифеста", async () => {
  await expect(
    registerOrderRequest(runId, { ...input, name: "Другой покупатель" }),
  ).rejects.toThrow();
  vi.stubEnv("SEED_UPDATE_TARGET", "otherprojectabcdefgh");
  await expect(registerOrderRequest(runId, input)).rejects.toThrow();
  expect(state.manifest).toBeNull();
  expect(state.connect).not.toHaveBeenCalled();
});
it("после потерянного ответа находит заявку по зарегистрированному ключу и удаляет точные ID", async () => {
  await registerOrderRequest(runId, input);
  state.order.findUnique.mockResolvedValue(row());
  await cleanupTestOrder(runId, key);
  expect(state.orderItem.deleteMany).toHaveBeenCalledExactlyOnceWith({
    where: { id: { in: ["exact-item-id"] }, orderId: 321 },
  });
  expect(state.order.delete).toHaveBeenCalledExactlyOnceWith({
    where: { id: 321, idempotencyKey: key },
  });
  expect(state.transaction).toHaveBeenCalledExactlyOnceWith(
    expect.any(Function),
    { isolationLevel: "Serializable", maxWait: 10_000, timeout: 30_000 },
  );
  expect(JSON.parse(state.manifest ?? "null")).toEqual({
    runId,
    key,
    items: input.items,
    state: "cleaned",
    orderId: 321,
    itemIds: ["exact-item-id"],
  });
  await cleanupTestOrder(runId, key);
  expect(state.order.delete).toHaveBeenCalledTimes(1);
});
it.each([
  { name: "Чужая заявка" },
  { status: "CONFIRMED" },
  { comment: "other-run" },
  { email: "other@example.com" },
  { phone: "other" },
  { items: [{ id: "foreign", productId: "other", quantity: 2 }] },
  { items: [{ id: "foreign", productId: "existing-product", quantity: 1 }] },
])("несовпадение владения не позволяет начать удаление %#", async (change) => {
  await registerOrderRequest(runId, input);
  state.order.findUnique.mockResolvedValue({ ...row(), ...change });
  await expect(cleanupTestOrder(runId, key)).rejects.toThrow(
    "очистка заявки не завершена",
  );
  expect(state.orderItem.deleteMany).not.toHaveBeenCalled();
  expect(state.order.delete).not.toHaveBeenCalled();
});
it("неизвестный исход POST сохраняет registered для последующей очистки", async () => {
  await registerOrderRequest(runId, input);
  await expect(cleanupTestOrder(runId, key)).rejects.toThrow();
  expect(JSON.parse(state.manifest ?? "null").state).toBe("registered");
  expect(state.order.delete).not.toHaveBeenCalled();
});
it("повтор после удаления и несохранённого cleaned проверяет точные ID", async () => {
  state.manifest = JSON.stringify({
    runId,
    key,
    items: input.items,
    state: "registered",
    orderId: 321,
    itemIds: ["exact-item-id"],
  });
  await cleanupTestOrder(runId, key);
  expect(state.order.findUnique).toHaveBeenCalledWith({
    where: { id: 321 },
    select: { id: true },
  });
  expect(state.orderItem.count).toHaveBeenCalledWith({
    where: { id: { in: ["exact-item-id"] } },
  });
  expect(state.order.delete).not.toHaveBeenCalled();
  expect(JSON.parse(state.manifest ?? "null").state).toBe("cleaned");
});
it("неполное удаление позиций прерывает транзакцию до удаления заявки", async () => {
  await registerOrderRequest(runId, input);
  state.order.findUnique.mockResolvedValue(row());
  state.orderItem.deleteMany.mockResolvedValue({ count: 0 });
  await expect(cleanupTestOrder(runId, key)).rejects.toThrow();
  expect(state.order.delete).not.toHaveBeenCalled();
  expect(JSON.parse(state.manifest ?? "null").state).toBe("registered");
});
