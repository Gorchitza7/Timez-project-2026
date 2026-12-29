import { z } from "zod";
import { orderStatusLabels } from "@/lib/constants";
import type { OrderFormData } from "./order";
export const orderStatusSchema = z.enum([
  "NEW",
  "IN_PROGRESS",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export const orderIdSchema = z.int().positive().max(2_147_483_647);
export const orderStatusChangeSchema = z.strictObject({
  id: orderIdSchema,
  status: orderStatusSchema,
});
export type OrderStatusResult =
  | { success: true; data: { status: OrderStatus } }
  | { success: false; error: { message: string } };
export interface ManagedOrderSummary {
  id: number;
  createdAt: string;
  name: string;
  phone: string;
  total: string;
  status: OrderStatus;
}
export interface ManagedOrder extends ManagedOrderSummary {
  email: string | null;
  city: string;
  comment: string | null;
  contactMethod: OrderFormData["contactMethod"];
  consentAt: string;
  items: {
    id: string;
    name: string;
    brandName: string;
    price: string;
    quantity: number;
    subtotal: string;
  }[];
}
export const orderStatusOptions = Object.entries(orderStatusLabels).map(
  ([value, label]) => ({ value, label }),
);
export function parseOrderParams(
  params: Record<string, string | string[] | undefined>,
) {
  const status = orderStatusSchema.safeParse(params.status);
  const value =
    typeof params.page === "string" && /^[1-9]\d*$/.test(params.page)
      ? Number(params.page)
      : 1;
  return {
    status: status.success ? status.data : undefined,
    page: Number.isSafeInteger(value) ? value : 1,
  };
}
export function orderPageHref(page: number, status?: OrderStatus) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return `/manage-store/orders${params.size ? `?${params}` : ""}`;
}
export function orderNumber(id: number) {
  return `№${String(id).padStart(4, "0")}`;
}
export function orderDate(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Kyiv",
  }).format(new Date(value));
}
