import "server-only";
import { cookies } from "next/headers";
import { getIronSession, type SessionOptions } from "iron-session";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
} from "@/lib/constants";
import type { AdminSession } from "@/lib/validation/auth";
import { getSessionEnv } from "@/server/env";

export function sessionOptions(): SessionOptions {
  return {
    cookieName: ADMIN_SESSION_COOKIE,
    password: getSessionEnv().SESSION_SECRET,
    ttl: ADMIN_SESSION_TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  };
}

export async function getAdminSession() {
  return getIronSession<AdminSession>(await cookies(), sessionOptions());
}

export async function createAdminSession(identity: AdminSession) {
  const session = await getAdminSession();
  session.adminId = identity.adminId;
  session.sessionVersion = identity.sessionVersion;
  await session.save();
}

export async function destroyAdminSession() {
  (await getAdminSession()).destroy();
}
