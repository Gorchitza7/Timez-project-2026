import "server-only";
import { ORDERS_PAGE_SIZE } from "@/lib/constants";
import {
  orderIdSchema,
  orderStatusChangeSchema,
  orderStatusSchema,
  type ManagedOrder,
  type ManagedOrderSummary,
  type OrderStatusResult,
} from "@/lib/validation/admin-order";
import { getDb } from "@/server/db";
import type { Prisma } from "@/server/generated/prisma/client";
const summarySelect = {
  id: true,
  createdAt: true,
  name: true,
  phone: true,
  total: true,
  status: true,
} satisfies Prisma.OrderSelect;
function summary(
  row: Prisma.OrderGetPayload<{ select: typeof summarySelect }>,
): ManagedOrderSummary {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    total: row.total.toFixed(2),
  };
}
export async function listManagedOrders(requestedPage = 1, status?: unknown) {
  const parsed = orderStatusSchema.safeParse(status);
  const where = parsed.success ? { status: parsed.data } : {};
  return getDb().$transaction(
    async (tx) => {
      const total = await tx.order.count({ where });
      const page = Math.min(
        Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1),
        Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE)),
      );
      const rows = await tx.order.findMany({
        where,
        select: summarySelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: ORDERS_PAGE_SIZE,
        skip: (page - 1) * ORDERS_PAGE_SIZE,
      });
      return {
        orders: rows.map(summary),
        total,
        page,
        pageSize: ORDERS_PAGE_SIZE,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export async function getManagedOrder(
  input: unknown,
): Promise<ManagedOrder | null> {
  const parsed = orderIdSchema.safeParse(input);
  if (!parsed.success) return null;
  const row = await getDb().order.findUnique({
    where: { id: parsed.data },
    select: {
      ...summarySelect,
      email: true,
      city: true,
      comment: true,
      contactMethod: true,
      consentAt: true,
      items: {
        select: {
          id: true,
          name: true,
          brandName: true,
          price: true,
          quantity: true,
        },
        orderBy: { id: "asc" },
      },
    },
  });
  if (!row) return null;
  return {
    ...summary(row),
    email: row.email,
    city: row.city,
    comment: row.comment,
    contactMethod: row.contactMethod,
    consentAt: row.consentAt.toISOString(),
    items: row.items.map((item) => ({
      ...item,
      price: item.price.toFixed(2),
      subtotal: item.price.mul(item.quantity).toFixed(2),
    })),
  };
}
export async function changeOrderStatus(
  input: unknown,
): Promise<OrderStatusResult> {
  const parsed = orderStatusChangeSchema.safeParse(input);
  if (!parsed.success)
    return {
      success: false,
      error: { message: "Некорректный номер заявки или статус." },
    };
  try {
    const { id, status } = parsed.data;
    const result = await getDb().order.updateMany({
      where: { id },
      data: { status },
    });
    if (!result.count)
      return { success: false, error: { message: "Заявка не найдена." } };
    return { success: true, data: { status } };
  } catch {
    return {
      success: false,
      error: { message: "Не удалось изменить статус. Попробуйте ещё раз." },
    };
  }
}
