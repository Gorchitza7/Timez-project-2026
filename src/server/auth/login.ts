import "server-only";
import { ADMIN_LOCKOUT_MS, ADMIN_LOGIN_ATTEMPTS } from "@/lib/constants";
import {
  adminCredentialsSchema,
  type AdminSession,
} from "@/lib/validation/auth";
import { getDb } from "@/server/db";
import type { Admin } from "@/server/generated/prisma/client";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "./password";

/** Пароль проверяется вне транзакции; состояние попыток сериализуется в БД. */
export async function authenticateAdmin(
  input: unknown,
): Promise<AdminSession | null> {
  const parsed = adminCredentialsSchema.safeParse(input);
  if (!parsed.success) {
    await verifyPassword("invalid-input", DUMMY_PASSWORD_HASH);
    return null;
  }
  const db = getDb();
  const snapshot = await db.admin.findUnique({
    where: { login: parsed.data.login },
  });
  const matches = await verifyPassword(
    parsed.data.password,
    snapshot?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (!snapshot) return null;

  return db.$transaction(
    async (tx) => {
      // Блокировка удерживается до commit; ожидание не использует устаревший счётчик.
      const [current] = await tx.$queryRaw<Admin[]>`
      SELECT "id", "login", "passwordHash", "sessionVersion", "failedLoginAttempts", "lockedUntil"
      FROM public."Admin" WHERE "id" = ${snapshot.id} FOR UPDATE
    `;
      if (
        !current ||
        current.passwordHash !== snapshot.passwordHash ||
        current.sessionVersion !== snapshot.sessionVersion
      )
        return null;
      // Часы БД после получения блокировки: единое время для всех экземпляров приложения.
      const [clock] = await tx.$queryRaw<
        { now: Date }[]
      >`SELECT clock_timestamp() AT TIME ZONE 'UTC' AS "now"`;
      const now = clock.now.getTime();
      if (current.lockedUntil && current.lockedUntil.getTime() > now)
        return null;
      if (matches) {
        await tx.admin.update({
          where: { id: current.id },
          data: { failedLoginAttempts: 0, lockedUntil: null },
          select: { id: true },
        });
        return { adminId: current.id, sessionVersion: current.sessionVersion };
      }
      const attempts =
        (current.lockedUntil ? 0 : current.failedLoginAttempts) + 1;
      await tx.admin.update({
        where: { id: current.id },
        data: {
          failedLoginAttempts: attempts,
          lockedUntil:
            attempts >= ADMIN_LOGIN_ATTEMPTS
              ? new Date(now + ADMIN_LOCKOUT_MS)
              : null,
        },
        select: { id: true },
      });
      return null;
    },
    { isolationLevel: "ReadCommitted", maxWait: 10_000, timeout: 5_000 },
  );
}
