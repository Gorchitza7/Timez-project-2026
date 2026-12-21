import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  manifest: null as string | null,
  tx: {
    brand: { create: vi.fn(), findUnique: vi.fn(), delete: vi.fn() },
    category: { create: vi.fn(), findUnique: vi.fn(), delete: vi.fn() },
    product: { createMany: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
    productPhoto: { count: vi.fn() },
    orderItem: { count: vi.fn() },
  },
  transaction: vi.fn(),
  connect: vi.fn(),
}));
vi.mock("node:fs/promises", () => ({
  mkdir: vi.fn(),
  writeFile: vi.fn(
    async (_path: string, value: string, options: { flag: string }) => {
      void _path;
      if (options.flag === "wx" && state.manifest !== null)
        throw new Error("Manifest exists");
      state.manifest = value;
    },
  ),
  readFile: vi.fn(async () => {
    if (state.manifest === null)
      throw Object.assign(new Error("Missing"), { code: "ENOENT" });
    return state.manifest;
  }),
}));
vi.mock("../../prisma/seed", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../prisma/seed")>();
  return { ...original, withSeedClient: state.connect };
});
import {
  cleanupScenario8,
  prepareScenario8,
  requireScenario8Ready,
  scenario8Fixture,
} from "../../e2e/support/database";

const runId = "12345678-1234-4123-8123-123456789abc";
const fixture = scenario8Fixture(runId);
const ids = fixture.products.map((p) => p.id);
beforeEach(() => {
  state.manifest = null;
  vi.resetAllMocks();
  vi.stubEnv("TIMEZ_E2E_RUN_ID", runId);
  vi.stubEnv("SEED_UPDATE_TARGET", "abcdefghijklmnopqrst");
  vi.stubEnv(
    "DIRECT_URL",
    "postgresql://postgres:fixture@db.abcdefghijklmnopqrst.supabase.co:5432/postgres",
  );
  vi.stubEnv(
    "DATABASE_URL",
    "postgresql://postgres.abcdefghijklmnopqrst:fixture@aws-0-region.pooler.supabase.com:6543/postgres",
  );
  state.connect.mockImplementation(
    async (
      _connection: string,
      run: (client: {
        $transaction: typeof state.transaction;
      }) => Promise<unknown>,
    ) => {
      void _connection;
      return run({ $transaction: state.transaction });
    },
  );
  state.transaction.mockImplementation(
    async (run: (tx: typeof state.tx) => Promise<unknown>) => run(state.tx),
  );
  state.tx.brand.findUnique.mockResolvedValue(fixture.brand);
  state.tx.category.findUnique.mockResolvedValue(fixture.category);
  state.tx.product.findMany.mockResolvedValue(
    fixture.products.map((p) => ({
      id: p.id,
      slug: p.slug,
      brandId: fixture.brand.id,
      categoryId: fixture.category.id,
    })),
  );
  state.tx.orderItem.count.mockResolvedValue(0);
  state.tx.productPhoto.count.mockResolvedValue(0);
  state.tx.product.deleteMany.mockResolvedValue({ count: 3 });
});

it("создаёт только свои записи в одной транзакции и разрешает очистку после commit", async () => {
  expect(state.manifest).toBeNull();
  await prepareScenario8();
  expect(state.transaction).toHaveBeenCalledTimes(1);
  expect(state.tx.brand.create).toHaveBeenCalledWith({ data: fixture.brand });
  expect(state.tx.category.create).toHaveBeenCalledWith({
    data: fixture.category,
  });
  expect(state.tx.product.createMany).toHaveBeenCalledWith({
    data: fixture.products.map((p) => ({
      ...p,
      brandId: fixture.brand.id,
      categoryId: fixture.category.id,
      price: expect.objectContaining({}),
      description: "Только E2E-сценарий 8",
      characteristics: [],
    })),
  });
  expect(state.tx.product.deleteMany).not.toHaveBeenCalled();
  expect(JSON.parse(state.manifest ?? "null")).toEqual({
    runId,
    state: "ready",
  });
  expect(await requireScenario8Ready()).toEqual(fixture);
});
it("коллизия/ошибка транзакции не разрешает удаление существующих ID", async () => {
  state.transaction.mockRejectedValueOnce(
    new Error("Prisma secret connection string"),
  );
  await expect(prepareScenario8()).rejects.toThrow(
    "подготовка сценария 8 не завершена",
  );
  expect(JSON.parse(state.manifest ?? "null")).toEqual({
    runId,
    state: "planned",
  });
  await expect(cleanupScenario8()).rejects.toThrow(
    "автоматическое удаление запрещено",
  );
  expect(state.tx.product.deleteMany).not.toHaveBeenCalled();
  expect(state.connect).toHaveBeenCalledTimes(1);
});
it("несовпадение проекта отклоняется до манифеста и подключения", async () => {
  vi.stubEnv("SEED_UPDATE_TARGET", "otherprojectabcdefgh");
  await expect(prepareScenario8()).rejects.toThrow();
  expect(state.manifest).toBeNull();
  expect(state.connect).not.toHaveBeenCalled();
});
it("очищает только точные ID и собственные справочники, сохраняет cleaned", async () => {
  state.manifest = JSON.stringify({ runId, state: "ready" });
  await cleanupScenario8();
  expect(state.tx.product.deleteMany).toHaveBeenCalledWith({
    where: {
      id: { in: ids },
      brandId: fixture.brand.id,
      categoryId: fixture.category.id,
    },
  });
  expect(state.tx.category.delete).toHaveBeenCalledWith({
    where: { id: fixture.category.id, slug: fixture.category.slug },
  });
  expect(state.tx.brand.delete).toHaveBeenCalledWith({
    where: {
      id: fixture.brand.id,
      slug: fixture.brand.slug,
      showOnBrandsPage: false,
    },
  });
  expect(state.transaction).toHaveBeenCalledWith(expect.any(Function), {
    isolationLevel: "Serializable",
    timeout: 30_000,
    maxWait: 10_000,
  });
  expect(JSON.parse(state.manifest ?? "null")).toEqual({
    runId,
    state: "cleaned",
  });
  await cleanupScenario8();
  expect(state.tx.product.deleteMany).toHaveBeenCalledTimes(1);
});
it.each(["foreign-brand", "foreign-product", "order", "photo"])(
  "не начинает удаление при нарушении владения/связях: %s",
  async (kind) => {
    state.manifest = JSON.stringify({ runId, state: "ready" });
    if (kind === "foreign-brand")
      state.tx.brand.findUnique.mockResolvedValue({
        ...fixture.brand,
        slug: "foreign",
      });
    if (kind === "foreign-product")
      state.tx.product.findMany.mockResolvedValue([{ id: "foreign" }]);
    if (kind === "order") state.tx.orderItem.count.mockResolvedValue(1);
    if (kind === "photo") state.tx.productPhoto.count.mockResolvedValue(1);
    await expect(cleanupScenario8()).rejects.toThrow(
      "очистка сценария 8 не завершена",
    );
    expect(state.tx.product.deleteMany).not.toHaveBeenCalled();
    expect(JSON.parse(state.manifest ?? "null")).toEqual({
      runId,
      state: "ready",
    });
  },
);
it("повторная очистка после успешного удаления и несохранённого cleaned безопасна", async () => {
  state.manifest = JSON.stringify({ runId, state: "ready" });
  state.tx.brand.findUnique.mockResolvedValue(null);
  state.tx.category.findUnique.mockResolvedValue(null);
  state.tx.product.findMany.mockResolvedValue([]);
  await cleanupScenario8();
  expect(state.tx.product.deleteMany).not.toHaveBeenCalled();
  expect(JSON.parse(state.manifest ?? "null")).toEqual({
    runId,
    state: "cleaned",
  });
});
it("отсутствующий/чужой манифест не даёт удалить данные", async () => {
  await cleanupScenario8();
  expect(state.connect).not.toHaveBeenCalled();
  state.manifest = JSON.stringify({ runId: "another-run", state: "ready" });
  await expect(cleanupScenario8()).rejects.toThrow("неверный манифест");
  expect(state.connect).not.toHaveBeenCalled();
});
