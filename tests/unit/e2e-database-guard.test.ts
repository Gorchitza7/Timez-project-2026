import { expect, it } from "vitest";
import { Client } from "pg";
import {
  scenario8ConnectionString,
  scenario8Fixture,
  scenario8ManifestPath,
} from "../../e2e/support/database";

// Искусственные адреса: эти тесты не создают клиента и не обращаются к сети.
const target = "abcdefghijklmnopqrst";
const env = {
  SEED_UPDATE_TARGET: target,
  DIRECT_URL: `postgresql://postgres:fixture@db.${target}.supabase.co:5432/postgres?sslmode=require`,
  DATABASE_URL: `postgresql://postgres.${target}:fixture@aws-0-region.pooler.supabase.com:6543/postgres?sslmode=require`,
};
it("переиспользует защиту seed, разрешает pooler приложения только того же проекта", () => {
  expect(scenario8ConnectionString(env)).toBe(env.DIRECT_URL);
  expect(env.DATABASE_URL).toContain(":6543/");
  expect(
    scenario8ConnectionString({
      ...env,
      DIRECT_URL: env.DATABASE_URL.replace(":6543", ":5432"),
    }),
  ).toBe(env.DATABASE_URL.replace(":6543", ":5432"));
});
it.each(["true", "false"])(
  "разрешает pgbouncer=%s только в DATABASE_URL без изменения назначения pg",
  (value) => {
    const databaseUrl = `${env.DATABASE_URL}&pgbouncer=${value}`;
    expect(
      scenario8ConnectionString({ ...env, DATABASE_URL: databaseUrl }),
    ).toBe(env.DIRECT_URL);
    // Только конструктор установленного драйвера, без connect() и доступа к БД.
    const original = new Client({ connectionString: env.DATABASE_URL });
    const withPgbouncer = new Client({ connectionString: databaseUrl });
    const destination = (client: Client) => ({
      host: client.host,
      port: client.port,
      user: client.user,
      database: client.database,
    });
    expect(destination(withPgbouncer)).toEqual(destination(original));
    expect(destination(withPgbouncer)).toEqual({
      host: "aws-0-region.pooler.supabase.com",
      port: 6543,
      user: `postgres.${target}`,
      database: "postgres",
    });
    expect(() =>
      scenario8ConnectionString({
        ...env,
        DIRECT_URL: `${env.DIRECT_URL}&pgbouncer=${value}`,
      }),
    ).toThrow();
  },
);
it.each(["unknown", "host", "port", "user", "database", "password"])(
  "pgbouncer не разрешает дополнительный параметр %s",
  (key) => {
    expect(() =>
      scenario8ConnectionString({
        ...env,
        DATABASE_URL: `${env.DATABASE_URL}&pgbouncer=true&${key}=elsewhere`,
      }),
    ).toThrow("параметры URL");
  },
);
it.each([
  { SEED_UPDATE_TARGET: undefined },
  { SEED_UPDATE_TARGET: "differentprojectabcd" },
  { DIRECT_URL: undefined },
  { DIRECT_URL: env.DATABASE_URL },
  { DATABASE_URL: undefined },
  { DATABASE_URL: "invalid" },
  { DATABASE_URL: env.DIRECT_URL },
  { DATABASE_URL: env.DATABASE_URL.replace(":6543", ":5432") },
  { DATABASE_URL: env.DATABASE_URL.replace(":6543", "") },
  { DATABASE_URL: env.DATABASE_URL.replace(`postgres.${target}`, "postgres") },
  { DATABASE_URL: env.DATABASE_URL.replace("postgresql:", "https:") },
  { DATABASE_URL: `${env.DATABASE_URL}#fragment` },
  { DATABASE_URL: env.DATABASE_URL.replace(target, "differentprojectabcd") },
  { DATABASE_URL: env.DATABASE_URL.replace("/postgres", "/other") },
  { DATABASE_URL: `${env.DATABASE_URL}&host=elsewhere` },
  {
    DATABASE_URL: env.DATABASE_URL.replace(
      ".pooler.supabase.com",
      ".pooler.supabase.com.evil.test",
    ),
  },
  { DATABASE_URL: env.DIRECT_URL.replace(":5432", ":6543") },
])("отклоняет небезопасное назначение до записи %#", (overrides) => {
  expect(() => scenario8ConnectionString({ ...env, ...overrides })).toThrow();
  try {
    scenario8ConnectionString({ ...env, ...overrides });
  } catch (error) {
    expect(String(error)).not.toContain("fixture@");
    expect(String(error)).not.toContain("postgresql://");
  }
});
it("минимальный набор имеет только собственные ID, скрытый бренд и три нужных состояния", () => {
  const runId = "12345678-1234-4123-8123-123456789abc";
  const fixture = scenario8Fixture(runId);
  expect(fixture.brand.showOnBrandsPage).toBe(false);
  expect(fixture.products).toHaveLength(3);
  expect(fixture.products.map((p) => p.availability)).toEqual([
    "OUT_OF_STOCK",
    "IN_STOCK",
    "IN_STOCK",
  ]);
  expect(fixture.products.map((p) => p.deletedAt !== null)).toEqual([
    false,
    true,
    false,
  ]);
  for (const entry of [fixture.brand, fixture.category, ...fixture.products])
    expect(entry.id).toContain(runId);
  expect(scenario8ManifestPath(runId)).toMatch(
    new RegExp(`\.e2e-state/scenario8-${runId}\\.json$`),
  );
});
it.each(["", "../foreign", "existing-product"])(
  "отклоняет произвольный ID запуска %s",
  (runId) => {
    expect(() => scenario8Fixture(runId)).toThrow();
    expect(() => scenario8ManifestPath(runId)).toThrow();
  },
);
