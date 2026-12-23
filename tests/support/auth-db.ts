import { vi } from "vitest";
import type { Admin } from "@/server/generated/prisma/client";

export const authDbState = {
  admin: null as Admin | null,
  tail: Promise.resolve(),
  locks: 0,
  writes: 0,
  failCommit: false,
};

export const authDb = {
  admin: {
    findUnique: vi.fn(
      async ({ where }: { where: { id?: string; login?: string } }) => {
        const row = authDbState.admin;
        return row && (where.id === row.id || where.login === row.login)
          ? { ...row }
          : null;
      },
    ),
  },
  $transaction: vi.fn(
    async <T>(
      run: (tx: typeof txShape) => Promise<T>,
      options: { isolationLevel: string },
    ) => {
      if (options.isolationLevel !== "ReadCommitted")
        throw new Error("Unexpected isolation");
      let unlock: (() => void) | undefined;
      let original: Admin | null = null;
      let hasLock = false;
      const tx = {
        $queryRaw: async (
          strings: TemplateStringsArray,
          ...values: unknown[]
        ) => {
          const sql = strings.join("?").replace(/\s+/g, " ").trim();
          if (
            sql ===
            'SELECT "id", "login", "passwordHash", "sessionVersion", "failedLoginAttempts", "lockedUntil" FROM public."Admin" WHERE "id" = ? FOR UPDATE'
          ) {
            if (values.length !== 1) throw new Error("Expected bound ID");
            const before = authDbState.tail;
            authDbState.tail = new Promise<void>((resolve) => {
              unlock = resolve;
            });
            await before;
            hasLock = true;
            authDbState.locks++;
            original = authDbState.admin && { ...authDbState.admin };
            return original?.id === values[0] ? [{ ...original }] : [];
          }
          if (
            sql === `SELECT clock_timestamp() AT TIME ZONE 'UTC' AS "now"` &&
            hasLock
          )
            return [{ now: new Date() }];
          throw new Error("Unexpected SQL or missing row lock");
        },
        admin: {
          update: async ({
            where,
            data,
          }: {
            where: { id: string };
            data: { failedLoginAttempts: number; lockedUntil: Date | null };
          }) => {
            if (!hasLock || authDbState.admin?.id !== where.id)
              throw new Error("Write without row lock");
            authDbState.admin = { ...authDbState.admin, ...data };
            authDbState.writes++;
            return { id: where.id };
          },
        },
      };
      try {
        const result = await run(tx);
        if (authDbState.failCommit) throw new Error("commit failed");
        return result;
      } catch (error) {
        if (hasLock) authDbState.admin = original;
        throw error;
      } finally {
        unlock?.();
      }
    },
  ),
};

// Только контракт callback mock; неизвестные SQL/записи отклоняются выше.
declare const txShape: {
  $queryRaw: (
    strings: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<unknown[]>;
  admin: {
    update: (args: {
      where: { id: string };
      data: { failedLoginAttempts: number; lockedUntil: Date | null };
    }) => Promise<{ id: string }>;
  };
};

export function resetAuthDb() {
  authDbState.admin = {
    id: "test-admin",
    login: "owner",
    passwordHash: "mock-hash",
    sessionVersion: 4,
    failedLoginAttempts: 0,
    lockedUntil: null,
  };
  authDbState.tail = Promise.resolve();
  authDbState.locks = 0;
  authDbState.writes = 0;
  authDbState.failCommit = false;
  authDb.admin.findUnique.mockClear();
  authDb.$transaction.mockClear();
}
