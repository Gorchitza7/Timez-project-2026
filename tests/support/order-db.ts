import { vi } from "vitest";
import { Prisma } from "@/server/generated/prisma/client";

export const orderInput = {
  idempotencyKey: "12345678-1234-4123-8123-123456789abc",
  name: "Тестовый покупатель",
  phone: "+380671234567",
  city: "Киев",
  contactMethod: "CALL" as const,
  consent: true,
  items: [
    { productId: "a", quantity: 3 },
    { productId: "b", quantity: 2 },
  ],
};
export const notification = () => ({
  id: 12,
  name: orderInput.name,
  phone: orderInput.phone,
  total: new Prisma.Decimal("57.02"),
  items: [
    { name: "Часы A", price: new Prisma.Decimal("12.34"), quantity: 3 },
    { name: "Часы B", price: new Prisma.Decimal("10"), quantity: 2 },
  ],
});
export const products = () => [
  {
    id: "a",
    name: "Часы A",
    price: new Prisma.Decimal("12.34"),
    availability: "IN_STOCK",
    brand: { name: "Марка A" },
  },
  {
    id: "b",
    name: "Часы B",
    price: new Prisma.Decimal("10"),
    availability: "ON_ORDER",
    brand: { name: "Марка B" },
  },
];
export const orderDb = {
  order: { findUnique: vi.fn<() => Promise<{ id: number } | null>>() },
  $transaction: vi.fn(),
};
export const orderTx = {
  product: { findMany: vi.fn<() => Promise<ReturnType<typeof products>>>() },
  order: { create: vi.fn<() => Promise<ReturnType<typeof notification>>>() },
};
export function resetOrderDb() {
  orderDb.order.findUnique.mockReset().mockResolvedValue(null);
  orderTx.product.findMany.mockReset().mockResolvedValue(products());
  orderTx.order.create.mockReset().mockResolvedValue(notification());
  orderDb.$transaction
    .mockReset()
    .mockImplementation(async (run: (tx: typeof orderTx) => Promise<unknown>) =>
      run(orderTx),
    );
}
export function uniqueConflict(target = "idempotencyKey") {
  return new Prisma.PrismaClientKnownRequestError("synthetic conflict", {
    code: "P2002",
    clientVersion: "7.10.1",
    meta: { target: [target] },
  });
}
