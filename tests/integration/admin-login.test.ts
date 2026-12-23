import { beforeEach, expect, it, vi } from "vitest";
import { authDb, authDbState, resetAuthDb } from "../support/auth-db";
vi.mock("@/server/db", () => ({ getDb: () => authDb }));
vi.mock("@/server/auth/password", () => ({
  DUMMY_PASSWORD_HASH: "dummy-hash",
  verifyPassword: vi.fn(
    async (password: string) => password === "correct-password",
  ),
}));
import { authenticateAdmin } from "@/server/auth/login";
import { verifyPassword } from "@/server/auth/password";

const login = (password = "wrong-password") =>
  authenticateAdmin({ login: "owner", password });
beforeEach(() => {
  resetAuthDb();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-23T12:00:00Z"));
});

it("успешный вход возвращает только идентификатор и версию, сбрасывает ошибки", async () => {
  authDbState.admin!.failedLoginAttempts = 9;
  expect(await login("correct-password")).toEqual({
    adminId: "test-admin",
    sessionVersion: 4,
  });
  expect(authDbState.admin).toMatchObject({
    failedLoginAttempts: 0,
    lockedUntil: null,
  });
});
it("блокирует ровно десятую ошибку на 15 минут; верный пароль тоже не проходит во время блокировки", async () => {
  for (let index = 0; index < 9; index++) expect(await login()).toBeNull();
  expect(authDbState.admin).toMatchObject({
    failedLoginAttempts: 9,
    lockedUntil: null,
  });
  expect(await login()).toBeNull();
  const until = new Date("2026-12-23T12:15:00Z");
  expect(authDbState.admin).toMatchObject({
    failedLoginAttempts: 10,
    lockedUntil: until,
  });
  vi.setSystemTime(new Date("2026-12-23T12:14:59.999Z"));
  expect(await login()).toBeNull();
  expect(await login("correct-password")).toBeNull();
  expect(authDbState.admin).toMatchObject({
    failedLoginAttempts: 10,
    lockedUntil: until,
  });
  expect(authDbState.writes).toBe(10);
});
it.each(["wrong-password", "correct-password"])(
  "после истечения блокировки начинается новый цикл: %s",
  async (password) => {
    authDbState.admin!.failedLoginAttempts = 10;
    authDbState.admin!.lockedUntil = new Date();
    const result = await login(password);
    expect(Boolean(result)).toBe(password === "correct-password");
    expect(authDbState.admin).toMatchObject({
      failedLoginAttempts: password === "correct-password" ? 0 : 1,
      lockedUntil: null,
    });
  },
);
it("40 параллельных ошибок дают ровно 10 записей и одну неизменную блокировку", async () => {
  expect(
    (await Promise.all(Array.from({ length: 40 }, () => login()))).every(
      (value) => value === null,
    ),
  ).toBe(true);
  expect(authDbState.admin).toMatchObject({
    failedLoginAttempts: 10,
    lockedUntil: new Date("2026-12-23T12:15:00Z"),
  });
  expect(authDbState.writes).toBe(10);
  expect(authDbState.locks).toBe(40);
});
it("конкурирующие успех и десятая ошибка учитываются в порядке блокировки", async () => {
  authDbState.admin!.failedLoginAttempts = 9;
  expect(await Promise.all([login(), login("correct-password")])).toEqual([
    null,
    null,
  ]);
  resetAuthDb();
  authDbState.admin!.failedLoginAttempts = 9;
  expect(await Promise.all([login("correct-password"), login()])).toEqual([
    { adminId: "test-admin", sessionVersion: 4 },
    null,
  ]);
  expect(authDbState.admin!.failedLoginAttempts).toBe(1);
});
it("неизвестный логин тоже выполняет одну bcrypt-проверку и не создаёт запись", async () => {
  expect(
    await authenticateAdmin({ login: "absent", password: "wrong-password" }),
  ).toBeNull();
  expect(verifyPassword).toHaveBeenCalledWith("wrong-password", "dummy-hash");
  expect(authDb.$transaction).not.toHaveBeenCalled();
});
it.each([
  {},
  { login: "owner", password: "я".repeat(37) },
  { login: "owner", password: "x".repeat(73) },
])(
  "невалидные данные не попадают в bcrypt как пароль и не обращаются к БД: %j",
  async (input) => {
    expect(await authenticateAdmin(input)).toBeNull();
    expect(verifyPassword).toHaveBeenCalledWith("invalid-input", "dummy-hash");
    expect(authDb.admin.findUnique).not.toHaveBeenCalled();
  },
);
it.each(["passwordHash", "sessionVersion", "deleted"])(
  "сброс/удаление администратора между проверкой пароля и записью отменяет вход: %s",
  async (field) => {
    vi.mocked(verifyPassword).mockImplementationOnce(async () => {
      if (field === "passwordHash")
        authDbState.admin!.passwordHash = "new-hash";
      else if (field === "sessionVersion") authDbState.admin!.sessionVersion++;
      else authDbState.admin = null;
      return true;
    });
    expect(await login("correct-password")).toBeNull();
    expect(authDbState.writes).toBe(0);
  },
);
it("сбой commit не возвращает разрешение входа и откатывает сброс счётчика", async () => {
  authDbState.admin!.failedLoginAttempts = 5;
  authDbState.failCommit = true;
  await expect(login("correct-password")).rejects.toThrow("commit failed");
  expect(authDbState.admin!.failedLoginAttempts).toBe(5);
});
