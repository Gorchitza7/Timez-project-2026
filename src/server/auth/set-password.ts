import "server-only";
import type { PrismaClient } from "@/server/generated/prisma/client";
import {
  adminLoginSchema,
  newAdminPasswordSchema,
} from "@/lib/validation/auth";
import { hashPassword } from "./password";

/** Только CLI: не экспортируется в Server Actions или Route Handlers. */
export async function setAdminPassword(
  db: Pick<PrismaClient, "admin">,
  login: string,
  password: string,
) {
  const validLogin = adminLoginSchema.parse(login);
  const passwordHash = await hashPassword(
    newAdminPasswordSchema.parse(password),
  );
  // Один upsert: сброс счётчика и отзыв сессий атомарны с заменой хеша.
  await db.admin.upsert({
    where: { login: validLogin },
    create: {
      login: validLogin,
      passwordHash,
      sessionVersion: 0,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    update: {
      passwordHash,
      sessionVersion: { increment: 1 },
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    select: { id: true },
  });
}
