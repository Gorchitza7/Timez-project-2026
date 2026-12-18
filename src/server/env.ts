import "server-only";
import { z } from "zod";

const databaseUrlSchema = z
  .url({ protocol: /^postgres(?:ql)?$/ })
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.hostname.length > 0 && url.pathname.length > 1;
    } catch {
      return false;
    }
  });

const serverEnvSchema = z.object({
  DATABASE_URL: databaseUrlSchema,
  DIRECT_URL: databaseUrlSchema,
});

type ServerEnv = z.infer<typeof serverEnvSchema>;
let serverEnv: ServerEnv | undefined;

/** Проверка отложена до первого обращения к БД; импорт не требует секретов. */
export function getServerEnv(): ServerEnv {
  if (serverEnv) return serverEnv;

  const result = serverEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
  });

  if (!result.success) {
    const fields = [
      ...new Set(result.error.issues.map((issue) => issue.path[0])),
    ];
    // Полный ZodError и входные значения могут содержать секреты.
    throw new Error(`Некорректные переменные окружения: ${fields.join(", ")}`);
  }

  serverEnv = result.data;
  return serverEnv;
}
