import { beforeEach, expect, it, vi } from "vitest";
import { sealData, unsealData } from "iron-session";
import { NextRequest } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
} from "@/lib/constants";

const state = vi.hoisted(() => ({
  value: undefined as string | undefined,
  set: vi.fn(),
  findUnique: vi.fn(),
  authenticate: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    has: () => state.value !== undefined,
    get: () =>
      state.value === undefined
        ? undefined
        : { name: "timez-admin", value: state.value },
    getAll: () =>
      state.value === undefined
        ? []
        : [{ name: "timez-admin", value: state.value }],
    set: state.set,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/server/db", () => ({
  getDb: () => ({ admin: { findUnique: state.findUnique } }),
}));
vi.mock("@/server/auth/login", () => ({
  authenticateAdmin: state.authenticate,
}));
import { requireAdmin, readAdmin } from "@/server/auth/guard";
import { createAdminSession, sessionOptions } from "@/server/auth/session";
import { getSessionEnv } from "@/server/env";
import { loginAction, logoutAction } from "@/actions/auth";
import { GET as clearExpired } from "@/app/manage-store/session-expired/route";
import OrdersPage from "@/app/manage-store/orders/page";
import LoginPage from "@/app/manage-store/page";
import { metadata } from "@/app/manage-store/layout";
import { proxy } from "@/proxy";

const password = "synthetic-session-key-for-tests-only-123456";
const identity = { adminId: "synthetic-admin", sessionVersion: 3 };
const form = () => {
  const data = new FormData();
  data.set("login", "owner");
  data.set("password", "synthetic-password");
  return data;
};
beforeEach(() => {
  state.value = undefined;
  state.set
    .mockReset()
    .mockImplementation(
      (name: string, value: string, options: { maxAge?: number }) => {
        if (name === ADMIN_SESSION_COOKIE)
          state.value = options.maxAge === 0 ? undefined : value;
      },
    );
  state.findUnique
    .mockReset()
    .mockResolvedValue({ id: identity.adminId, sessionVersion: 3 });
  state.authenticate.mockReset().mockResolvedValue(identity);
  vi.stubEnv("SESSION_SECRET", password);
});
it("вход выдаёт настоящую cookie с двумя полями и ведёт на заглушку заявок", async () => {
  await expect(loginAction(null, form())).rejects.toThrow(
    "redirect:/manage-store/orders",
  );
  expect(await unsealData(state.value!, { password })).toEqual(identity);
  expect(state.set).toHaveBeenCalledWith(
    ADMIN_SESSION_COOKIE,
    expect.any(String),
    expect.objectContaining({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: ADMIN_SESSION_TTL_SECONDS - 60,
    }),
  );
  expect(await requireAdmin()).toEqual(identity);
  expect(state.findUnique).toHaveBeenCalledWith({
    where: { id: identity.adminId },
    select: { id: true, sessionVersion: true },
  });
});
it("неверные данные возвращают только общее сообщение без cookie", async () => {
  state.authenticate.mockResolvedValue(null);
  expect(await loginAction(null, form())).toEqual({
    success: false,
    error: {
      code: "INVALID_CREDENTIALS",
      message: "Неверный логин или пароль",
    },
  });
  expect(state.set).not.toHaveBeenCalled();
});
it("сбой БД не выдаёт сессию и не раскрывает исключение в ответе/журнале", async () => {
  state.authenticate.mockRejectedValue(new Error("private-db-url"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await loginAction(null, form())).toEqual({
    success: false,
    error: {
      code: "UNAVAILABLE",
      message: "Вход временно недоступен. Попробуйте позже.",
    },
  });
  expect(log).toHaveBeenCalledExactlyOnceWith("ADMIN_LOGIN_UNAVAILABLE");
  expect(state.set).not.toHaveBeenCalled();
});
it("выход проверяет доступ, удаляет cookie и закрывает следующую операцию", async () => {
  await createAdminSession(identity);
  await expect(logoutAction()).rejects.toThrow("redirect:/manage-store");
  expect(state.findUnique).toHaveBeenCalledTimes(1);
  expect(state.value).toBeUndefined();
  state.set.mockClear();
  await expect(logoutAction()).rejects.toThrow("redirect:/manage-store");
  expect(state.set).not.toHaveBeenCalled();
});
it("страница и прямой вызов операции без сессии прекращаются до доступа к БД", async () => {
  await expect(OrdersPage()).rejects.toThrow("redirect:/manage-store");
  await expect(logoutAction()).rejects.toThrow("redirect:/manage-store");
  expect(state.findUnique).not.toHaveBeenCalled();
});
it.each(["damaged", "expired", "foreign-key", "bad-shape"])(
  "отклоняет %s cookie без запроса к Admin; очистка выполняется в обработчике",
  async (kind) => {
    if (kind === "damaged") state.value = "not-a-sealed-cookie";
    if (kind === "foreign-key")
      state.value = await sealData(identity, {
        password: "another-synthetic-key-that-is-long-enough",
      });
    if (kind === "bad-shape")
      state.value = await sealData(
        { adminId: 123, sessionVersion: -1 },
        { password },
      );
    if (kind === "expired") {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-12-23T00:00:00Z"));
      state.value = await sealData(identity, {
        password,
        ttl: ADMIN_SESSION_TTL_SECONDS,
      });
      vi.setSystemTime(new Date("2026-12-23T08:02:00Z"));
    }
    await expect(requireAdmin()).rejects.toThrow(
      "redirect:/manage-store/session-expired",
    );
    expect(state.set).not.toHaveBeenCalled();
    expect(state.findUnique).not.toHaveBeenCalled();
    await expect(clearExpired()).rejects.toThrow("redirect:/manage-store");
    expect(state.value).toBeUndefined();
  },
);
it.each(["version", "deleted"])(
  "проверка Admin на каждом обращении отзывает сессию: %s",
  async (kind) => {
    await createAdminSession(identity);
    expect((await readAdmin()).admin).toEqual(identity);
    state.findUnique.mockResolvedValue(
      kind === "version" ? { id: identity.adminId, sessionVersion: 4 } : null,
    );
    await expect(requireAdmin("mutation")).rejects.toThrow(
      "redirect:/manage-store",
    );
    expect(state.value).toBeUndefined();
  },
);
it("обработчик очистки не завершает действующую сессию через GET", async () => {
  await createAdminSession(identity);
  state.set.mockClear();
  await expect(clearExpired()).rejects.toThrow("redirect:/manage-store/orders");
  expect(state.set).not.toHaveBeenCalled();
  await expect(LoginPage()).rejects.toThrow("redirect:/manage-store/orders");
});
it("ключ от 32 символов, безопасная ошибка и Secure в production", () => {
  vi.stubEnv("SESSION_SECRET", "x".repeat(31));
  expect(getSessionEnv).toThrow(
    "Некорректная переменная окружения: SESSION_SECRET",
  );
  vi.stubEnv("SESSION_SECRET", "x".repeat(32));
  expect(getSessionEnv().SESSION_SECRET).toHaveLength(32);
  vi.stubEnv("NODE_ENV", "production");
  expect(sessionOptions().cookieOptions?.secure).toBe(true);
  expect(sessionOptions().ttl).toBe(28800);
});
it("proxy проверяет только наличие cookie; metadata/заголовки запрещают индексацию и кэш", () => {
  const response = proxy(
    new NextRequest("https://timez.test/manage-store/orders"),
  );
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(
    "https://timez.test/manage-store",
  );
  expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(metadata.robots).toEqual({ index: false, follow: false });
  expect(proxy(new NextRequest("https://timez.test/manage-store")).status).toBe(
    200,
  );
  expect(
    proxy(
      new NextRequest("https://timez.test/manage-store/orders", {
        headers: { cookie: `${ADMIN_SESSION_COOKIE}=invalid` },
      }),
    ).status,
  ).toBe(200);
  expect(state.findUnique).not.toHaveBeenCalled();
});
