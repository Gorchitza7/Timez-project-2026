import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI использует прямое подключение. generate/validate не требуют БД.
    url: process.env.DIRECT_URL,
    // migrate dev автоматически создаёт временную shadow database через DIRECT_URL.
    // При отсутствии прав CREATE DATABASE останавливаемся, без обходных путей.
  },
});
