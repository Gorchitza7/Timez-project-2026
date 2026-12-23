import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_SESSION_COOKIE } from "@/lib/constants";
import { adminSessionSchema, type AdminSession } from "@/lib/validation/auth";
import { getDb } from "@/server/db";
import { destroyAdminSession, getAdminSession } from "./session";

export async function readAdmin(): Promise<{
  admin: AdminSession | null;
  hasCookie: boolean;
}> {
  const hasCookie = (await cookies()).has(ADMIN_SESSION_COOKIE);
  if (!hasCookie) return { admin: null, hasCookie };
  const parsed = adminSessionSchema.safeParse(await getAdminSession());
  if (!parsed.success) return { admin: null, hasCookie };
  const admin = await getDb().admin.findUnique({
    where: { id: parsed.data.adminId },
    select: { id: true, sessionVersion: true },
  });
  return {
    admin:
      admin?.sessionVersion === parsed.data.sessionVersion ? parsed.data : null,
    hasCookie,
  };
}

/** Проверка нужна в каждой защищённой странице, Action и Route Handler. */
export async function requireAdmin(
  context: "page" | "mutation" = "page",
): Promise<AdminSession> {
  const result = await readAdmin();
  if (result.admin) return result.admin;
  if (result.hasCookie) {
    if (context === "mutation") await destroyAdminSession();
    else redirect("/manage-store/session-expired");
  }
  redirect("/manage-store");
}
