import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth/guard";

/** Удаляет только недействительную cookie. Действующий вход GET не завершает. */
export async function GET() {
  await requireAdmin("mutation");
  redirect("/manage-store/orders");
}
