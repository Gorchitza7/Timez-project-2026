import { expect, it, vi } from "vitest";
import { compare, getRounds } from "bcryptjs";
import {
  adminPasswordSchema,
  newAdminPasswordSchema,
} from "@/lib/validation/auth";
import {
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
} from "@/server/auth/password";
import { setAdminPassword } from "@/server/auth/set-password";
import type { PrismaClient } from "@/server/generated/prisma/client";

it("считает 72 байта UTF-8, не символы; пароль не обрезается и не trim-ится", () => {
  for (const value of [
    "x".repeat(72),
    "я".repeat(36),
    "😀".repeat(18),
    "  password  ",
  ])
    expect(adminPasswordSchema.parse(value)).toBe(value);
  for (const value of ["x".repeat(73), "я".repeat(37), "😀".repeat(19), ""])
    expect(adminPasswordSchema.safeParse(value).success).toBe(false);
  expect(newAdminPasswordSchema.safeParse("short").success).toBe(false);
});
it("настоящий bcrypt: верный/неверный пароль и одинаковый cost фиктивного хеша", async () => {
  const hashed = await hashPassword("Synthetic-only-password");
  expect(hashed).not.toContain("Synthetic-only-password");
  expect(getRounds(hashed)).toBe(12);
  expect(getRounds(DUMMY_PASSWORD_HASH)).toBe(12);
  expect(await verifyPassword("Synthetic-only-password", hashed)).toBe(true);
  expect(await verifyPassword("different-password", hashed)).toBe(false);
  await expect(verifyPassword("x".repeat(73), hashed)).rejects.toThrow();
});
it("CLI выполняет один upsert: новый хеш, атомарный отзыв сессий и сброс блокировки", async () => {
  const upsert = vi.fn().mockResolvedValue({ id: "synthetic-admin" });
  const db = { admin: { upsert } } as unknown as Pick<PrismaClient, "admin">;
  await setAdminPassword(db, " owner ", "Synthetic-only-password");
  expect(upsert).toHaveBeenCalledTimes(1);
  const args = upsert.mock.calls[0][0];
  expect(args).toEqual({
    where: { login: "owner" },
    create: {
      login: "owner",
      passwordHash: expect.any(String),
      sessionVersion: 0,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    update: {
      passwordHash: expect.any(String),
      sessionVersion: { increment: 1 },
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    select: { id: true },
  });
  expect(args.create.passwordHash).toBe(args.update.passwordHash);
  expect(
    await compare("Synthetic-only-password", args.update.passwordHash),
  ).toBe(true);
});
