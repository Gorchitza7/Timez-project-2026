import "server-only";
import { z } from "zod";

const siteUrlSchema = z.url({ protocol: /^https?$/ }).refine((value) => {
  try {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === "/"
    );
  } catch {
    return false;
  }
});

/** Отдельно от секретов БД: используется также robots и корневым layout. */
export function getSiteUrl(): URL {
  const result = siteUrlSchema.safeParse(process.env.NEXT_PUBLIC_SITE_URL);
  if (!result.success)
    throw new Error("Некорректная переменная окружения: NEXT_PUBLIC_SITE_URL");
  return new URL(result.data);
}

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

const storagePublicEnvSchema = z.object({
  SUPABASE_URL: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname === "/"
    );
  }),
  SUPABASE_STORAGE_BUCKET: z
    .string()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$(?![\s\S])/),
});
const storageEnvSchema = storagePublicEnvSchema.extend({
  // Принимает и новый sb_secret_…, и прежний service_role JWT.
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(1),
});

/** Публичные URL не требуют привилегированного ключа. */
export function getStoragePublicEnv(): z.infer<typeof storagePublicEnvSchema> {
  const result = storagePublicEnvSchema.safeParse({
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
  });
  if (!result.success)
    throw new Error("Некорректная публичная конфигурация Storage");
  return result.data;
}

export function getStorageEnv(): z.infer<typeof storageEnvSchema> {
  const result = storageEnvSchema.safeParse({
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  if (!result.success)
    throw new Error("Некорректная серверная конфигурация Storage");
  return result.data;
}

const sessionEnvSchema = z.object({ SESSION_SECRET: z.string().min(32) });

/** Отдельная проверка: публичные страницы не требуют настройки авторизации. */
export function getSessionEnv(): z.infer<typeof sessionEnvSchema> {
  const result = sessionEnvSchema.safeParse({
    SESSION_SECRET: process.env.SESSION_SECRET,
  });
  if (!result.success)
    throw new Error("Некорректная переменная окружения: SESSION_SECRET");
  return result.data;
}

const telegramEnvSchema = z.object({
  TELEGRAM_BOT_TOKEN: z
    .string()
    .trim()
    .regex(/^\d+:[A-Za-z0-9_-]+$/),
  TELEGRAM_CHAT_ID: z
    .string()
    .trim()
    .regex(/^(?:-?\d+|@[A-Za-z0-9_]+)$/),
});
let telegramConfigurationReported = false;

/** Ошибка уведомлений не должна блокировать БД и приём заявок. */
export function getTelegramEnv(): z.infer<typeof telegramEnvSchema> | null {
  const result = telegramEnvSchema.safeParse({
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID,
  });
  if (result.success) return result.data;
  if (!telegramConfigurationReported) {
    telegramConfigurationReported = true;
    const log =
      process.env.NODE_ENV === "production" ? console.error : console.warn;
    log("TELEGRAM_CONFIGURATION_MISSING_OR_INVALID");
  }
  return null;
}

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
