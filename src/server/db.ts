import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { getServerEnv } from "./env";
import { PrismaClient } from "./generated/prisma/client";

const globalForDb = globalThis as typeof globalThis & {
  timezDb?: PrismaClient;
};

let db: PrismaClient | undefined;

/** Один клиент на процесс; в разработке переживает hot reload. */
export function getDb(): PrismaClient {
  if (db) return db;

  const env = getServerEnv();

  if (process.env.NODE_ENV !== "production" && globalForDb.timezDb) {
    db = globalForDb.timezDb;
    return db;
  }

  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    // Начальный лимит MVP: одно соединение на экземпляр serverless-приложения.
    // Параллельные запросы ждут в очереди; увеличивать после замеров и сверки лимитов.
    max: 1,
    connectionTimeoutMillis: 10_000,
  });
  // Без statementNameGenerator: именованные prepared statements несовместимы
  // с Supabase transaction pooler. TLS-параметры берутся из DATABASE_URL.
  db = new PrismaClient({ adapter, log: [] });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.timezDb = db;
  }

  return db;
}
