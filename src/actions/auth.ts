"use server";

import { redirect } from "next/navigation";
import { INVALID_LOGIN_MESSAGE, type LoginState } from "@/lib/validation/auth";
import { authenticateAdmin } from "@/server/auth/login";
import { requireAdmin } from "@/server/auth/guard";
import { createAdminSession, destroyAdminSession } from "@/server/auth/session";
import { getSessionEnv } from "@/server/env";

export async function loginAction(
  _previous: LoginState,
  form: FormData,
): Promise<LoginState> {
  try {
    // Не сбрасывать счётчик, если ключ сессии ещё не настроен.
    getSessionEnv();
    const identity = await authenticateAdmin({
      login: form.get("login"),
      password: form.get("password"),
    });
    if (!identity)
      return {
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: INVALID_LOGIN_MESSAGE },
      };
    await createAdminSession(identity);
  } catch {
    console.error("ADMIN_LOGIN_UNAVAILABLE");
    return {
      success: false,
      error: {
        code: "UNAVAILABLE",
        message: "Вход временно недоступен. Попробуйте позже.",
      },
    };
  }
  redirect("/manage-store/orders");
}

export async function logoutAction(): Promise<void> {
  await requireAdmin("mutation");
  await destroyAdminSession();
  redirect("/manage-store");
}
