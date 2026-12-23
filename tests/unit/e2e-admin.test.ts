import { beforeEach, expect, it, vi } from "vitest";
import type { FullConfig } from "@playwright/test";

const state = vi.hoisted(() => ({
  manifest: null as string | null,
  connect: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  delete: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("node:fs/promises", () => ({
  mkdir: vi.fn(),
  readFile: vi.fn(async () => {
    if (!state.manifest) throw new Error("Missing manifest");
    return state.manifest;
  }),
  writeFile: vi.fn(
    async (_path: string, content: string, options: { flag: string }) => {
      if (options.flag === "wx" && state.manifest)
        throw new Error("Manifest exists");
      state.manifest = content;
    },
  ),
}));
vi.mock("../../prisma/seed", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../prisma/seed")>()),
  withSeedClient: state.connect,
}));
vi.mock("bcryptjs", () => ({ hash: vi.fn(async () => "synthetic-hash") }));
import {
  adminFixture,
  assertAdminTestServer,
  cleanupTestAdmin,
  prepareTestAdmin,
} from "../../e2e/support/admin";

const runId = "12345678-1234-4123-8123-123456789abc";
const fixtureId = "12345678-1234-4123-8123-123456789def";
const env = {
  TIMEZ_E2E_RUN_ID: runId,
  SEED_UPDATE_TARGET: "abcdefghijklmnopqrst",
  DIRECT_URL:
    "postgresql://postgres:fixture@db.abcdefghijklmnopqrst.supabase.co:5432/postgres",
  DATABASE_URL:
    "postgresql://postgres.abcdefghijklmnopqrst:fixture@aws-0-region.pooler.supabase.com:6543/postgres",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  SESSION_SECRET: "synthetic-session-key-for-tests-only",
};
const config: Pick<FullConfig, "webServer"> = {
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    env: { TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "" },
  },
};
beforeEach(() => {
  state.manifest = null;
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  state.create.mockReset().mockResolvedValue({ id: "synthetic" });
  state.findUnique.mockReset().mockImplementation(async () => {
    const m = JSON.parse(state.manifest!);
    return { id: m.adminId, login: m.login };
  });
  state.delete.mockReset().mockResolvedValue({});
  state.transaction
    .mockReset()
    .mockImplementation(async (run) =>
      run({ admin: { findUnique: state.findUnique, delete: state.delete } }),
    );
  state.connect
    .mockReset()
    .mockImplementation(async (_connection, run) =>
      run({ admin: { create: state.create }, $transaction: state.transaction }),
    );
});
it("использует тот же guard БД/сервера и требует совпадения SESSION_SECRET", () => {
  expect(() => assertAdminTestServer(config, env)).not.toThrow();
  expect(() =>
    assertAdminTestServer(config, {
      ...env,
      SEED_UPDATE_TARGET: "differentprojectabcd",
    }),
  ).toThrow();
  expect(() =>
    assertAdminTestServer(config, { ...env, SESSION_SECRET: "short" }),
  ).toThrow();
  expect(() =>
    assertAdminTestServer(config, { ...env, TELEGRAM_BOT_TOKEN: "enabled" }),
  ).toThrow();
  expect(() =>
    assertAdminTestServer(
      { webServer: { ...config.webServer!, reuseExistingServer: true } },
      env,
    ),
  ).toThrow();
  expect(() =>
    assertAdminTestServer(
      {
        webServer: {
          ...config.webServer!,
          env: { ...config.webServer!.env, SESSION_SECRET: "other" },
        },
      },
      env,
    ),
  ).toThrow();
  expect(state.connect).not.toHaveBeenCalled();
});
it("создаёт уникального администратора, манифест готов только после записи, секреты не сохраняет", async () => {
  state.create.mockImplementation(async (args) => {
    expect(JSON.parse(state.manifest!).state).toBe("planned");
    expect(args.data).toMatchObject({
      passwordHash: "synthetic-hash",
      failedLoginAttempts: 0,
      lockedUntil: null,
      sessionVersion: 0,
    });
    return { id: args.data.id };
  });
  const admin = await prepareTestAdmin(config);
  expect(state.create).toHaveBeenCalledTimes(1);
  expect(state.manifest).not.toContain(admin.password);
  expect(state.manifest).not.toContain("synthetic-hash");
  expect(JSON.parse(state.manifest!)).toEqual({
    ...adminFixture(runId, admin.fixtureId),
    state: "ready",
  });
  await cleanupTestAdmin(runId, admin.fixtureId);
  expect(state.delete).toHaveBeenCalledExactlyOnceWith({
    where: { id: admin.adminId, login: admin.login },
  });
  expect(JSON.parse(state.manifest!).state).toBe("cleaned");
  await cleanupTestAdmin(runId, admin.fixtureId);
  expect(state.delete).toHaveBeenCalledTimes(1);
});
it("не обновляет существующего администратора при коллизии и не очищает planned", async () => {
  state.create.mockRejectedValue(new Error("unique collision"));
  await expect(prepareTestAdmin(config)).rejects.toThrow(
    "существующие записи не обновлялись",
  );
  const m = JSON.parse(state.manifest!);
  expect(m.state).toBe("planned");
  await expect(cleanupTestAdmin(runId, m.fixtureId)).rejects.toThrow(
    "автоматическое удаление запрещено",
  );
  expect(state.delete).not.toHaveBeenCalled();
});
it("отказывает до подключения при несовпадении целевой среды", async () => {
  vi.stubEnv("SEED_UPDATE_TARGET", "differentprojectabcd");
  await expect(prepareTestAdmin(config)).rejects.toThrow();
  expect(state.connect).not.toHaveBeenCalled();
  expect(state.manifest).toBeNull();
});
it("не удаляет чужую запись или чужой манифест", async () => {
  const admin = await prepareTestAdmin(config);
  state.findUnique.mockResolvedValue({
    id: admin.adminId,
    login: "real-owner",
  });
  await expect(cleanupTestAdmin(runId, admin.fixtureId)).rejects.toThrow(
    "очистка администратора не завершена",
  );
  expect(state.delete).not.toHaveBeenCalled();
  state.manifest = JSON.stringify({
    ...JSON.parse(state.manifest!),
    adminId: "real-admin",
  });
  await expect(cleanupTestAdmin(runId, admin.fixtureId)).rejects.toThrow(
    "чужой манифест",
  );
  expect(state.delete).not.toHaveBeenCalled();
});
it("после неясного исхода удаления сохраняет ready, допускает повтор после commit", async () => {
  const admin = await prepareTestAdmin(config);
  state.transaction.mockRejectedValueOnce(new Error("connection lost"));
  await expect(cleanupTestAdmin(runId, admin.fixtureId)).rejects.toThrow(
    "очистка администратора не завершена",
  );
  expect(JSON.parse(state.manifest!).state).toBe("ready");
  state.findUnique.mockResolvedValue(null);
  await cleanupTestAdmin(runId, admin.fixtureId);
  expect(JSON.parse(state.manifest!).state).toBe("cleaned");
});
it("отклоняет путь/идентификатор, не являющийся UUID", () => {
  expect(() => adminFixture("../other", fixtureId)).toThrow();
  expect(() => adminFixture(runId, "../other")).toThrow();
});
