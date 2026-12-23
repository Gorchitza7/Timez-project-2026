import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hash } from "bcryptjs";
import { z } from "zod";
import type { FullConfig } from "@playwright/test";
import { ADMIN_BCRYPT_ROUNDS } from "../../src/lib/constants";
import { withSeedClient } from "../../prisma/seed";
import { scenario8ConnectionString } from "./database";
import { assertOrdersTestServer } from "./orders";

const root = fileURLToPath(new URL("../../", import.meta.url));
const uuid = z.uuid({ version: "v4" });
const manifestSchema = z.strictObject({
  runId: uuid,
  fixtureId: uuid,
  adminId: z.string(),
  login: z.string(),
  state: z.enum(["planned", "ready", "cleaned"]),
});
type Manifest = z.infer<typeof manifestSchema>;

export function adminFixture(runId: string, fixtureId: string) {
  uuid.parse(runId);
  uuid.parse(fixtureId);
  const id = `zz-e2e-admin-${runId}-${fixtureId}`;
  return { runId, fixtureId, adminId: id, login: id };
}
function manifestPath(fixture: ReturnType<typeof adminFixture>) {
  return resolve(
    root,
    ".e2e-state",
    `admin-${fixture.runId}-${fixture.fixtureId}.json`,
  );
}
function connectionString() {
  return scenario8ConnectionString({
    DIRECT_URL: process.env.DIRECT_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    SEED_UPDATE_TARGET: process.env.SEED_UPDATE_TARGET,
  });
}
async function save(manifest: Manifest, exclusive = false) {
  await writeFile(manifestPath(manifest), JSON.stringify(manifest, null, 2), {
    flag: exclusive ? "wx" : "w",
  });
}
export function assertAdminTestServer(
  config: Pick<FullConfig, "webServer">,
  env: Record<string, string | undefined>,
) {
  assertOrdersTestServer(config, env);
  const secret = env.SESSION_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    (config.webServer?.env?.SESSION_SECRET !== undefined &&
      config.webServer.env.SESSION_SECRET !== secret)
  )
    throw new Error(
      "E2E: требуется SESSION_SECRET одинаковый для теста и локального сервера.",
    );
}

export async function prepareTestAdmin(config: Pick<FullConfig, "webServer">) {
  assertAdminTestServer(config, process.env);
  const fixture = adminFixture(process.env.TIMEZ_E2E_RUN_ID!, randomUUID());
  const connection = connectionString();
  // Пароль живёт только в памяти worker; в манифесте нет ни пароля, ни хеша.
  const password = randomBytes(24).toString("base64url");
  const passwordHash = await hash(password, ADMIN_BCRYPT_ROUNDS);
  await mkdir(resolve(root, ".e2e-state"), { recursive: true });
  await save({ ...fixture, state: "planned" }, true);
  try {
    await withSeedClient(connection, (db) =>
      db.admin.create({
        data: {
          id: fixture.adminId,
          login: fixture.login,
          passwordHash,
          sessionVersion: 0,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        select: { id: true },
      }),
    );
  } catch {
    throw new Error(
      "E2E: создание администратора не завершено; существующие записи не обновлялись. Манифест planned требует проверки владельцем при неизвестном результате commit.",
    );
  }
  await save({ ...fixture, state: "ready" });
  return { ...fixture, password };
}

export async function cleanupTestAdmin(runId: string, fixtureId: string) {
  const fixture = adminFixture(runId, fixtureId);
  const raw: unknown = JSON.parse(
    await readFile(manifestPath(fixture), "utf8"),
  );
  const manifest = manifestSchema.parse(raw);
  if (
    manifest.runId !== runId ||
    manifest.fixtureId !== fixtureId ||
    manifest.adminId !== fixture.adminId ||
    manifest.login !== fixture.login
  )
    throw new Error("E2E: чужой манифест администратора.");
  if (manifest.state === "cleaned") return;
  if (manifest.state !== "ready")
    throw new Error(
      "E2E: planned — автоматическое удаление запрещено; нужна проверка владельца.",
    );
  const connection = connectionString();
  try {
    await withSeedClient(connection, (db) =>
      db.$transaction(
        async (tx) => {
          const found = await tx.admin.findUnique({
            where: { id: fixture.adminId },
            select: { id: true, login: true },
          });
          if (!found) return; // Повтор после commit и сбоя сохранения cleaned.
          if (found.login !== fixture.login)
            throw new Error("Ownership mismatch");
          // Точный ID + логин; никаких prefix-delete или удаления реального Admin.
          await tx.admin.delete({
            where: { id: fixture.adminId, login: fixture.login },
          });
        },
        { isolationLevel: "Serializable", timeout: 30_000, maxWait: 10_000 },
      ),
    );
  } catch {
    throw new Error(
      "E2E: очистка администратора не завершена; сохранён манифест. Удаление ограничено точным ID и логином запуска.",
    );
  }
  await save({ ...fixture, state: "cleaned" });
}
