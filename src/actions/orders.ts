"use server";
import { refresh } from "next/cache";
import { requireAdmin } from "@/server/auth/guard";
import { changeOrderStatus } from "@/server/orders/queries";
export async function changeOrderStatusAction(input: unknown) {
  await requireAdmin("mutation");
  const result = await changeOrderStatus(input);
  if (result.success) refresh();
  return result;
}
