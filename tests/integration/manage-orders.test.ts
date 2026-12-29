import { beforeEach, expect, it, vi } from "vitest";
import { Prisma } from "@/server/generated/prisma/client";
import { ORDERS_PAGE_SIZE } from "@/lib/constants";
import {
  changeOrderStatus,
  getManagedOrder,
  listManagedOrders,
} from "@/server/orders/queries";
import type { OrderStatus } from "@/lib/validation/admin-order";
const rows = Array.from({ length: 30 }, (_, index) => ({
  id: index + 1,
  createdAt: new Date(Date.UTC(2026, 0, 1 + Math.floor(index / 2))),
  name: `Synthetic ${index}`,
  phone: "synthetic-phone",
  total: new Prisma.Decimal("20.10"),
  status: (index % 2 ? "NEW" : "COMPLETED") as OrderStatus,
}));
const detail = {
  ...rows[0],
  email: "synthetic@example.test",
  city: "Synthetic city",
  comment: "Synthetic comment",
  contactMethod: "CALL",
  consentAt: new Date("2026-01-01T00:00:00Z"),
  items: [
    {
      id: "item",
      name: "Снимок товара",
      brandName: "Снимок бренда",
      price: new Prisma.Decimal("10.05"),
      quantity: 2,
    },
  ],
};
function filtered(where: { status?: string }) {
  return rows.filter((row) => !where.status || row.status === where.status);
}
const db = {
  order: {
    count: vi.fn(
      async ({ where }: { where: { status?: string } }) =>
        filtered(where).length,
    ),
    findMany: vi.fn(
      async ({
        where,
        skip,
        take,
      }: {
        where: { status?: string };
        skip: number;
        take: number;
      }) =>
        filtered(where)
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id,
          )
          .slice(skip, skip + take),
    ),
    findUnique: vi.fn(async () => detail),
    updateMany: vi.fn(async () => ({ count: 1 })),
  },
  $transaction: vi.fn(
    async <T>(run: (tx: { order: typeof db.order }) => Promise<T>) =>
      run({ order: db.order }),
  ),
};
vi.mock("@/server/db", () => ({ getDb: () => db }));
beforeEach(() => {
  vi.clearAllMocks();
  db.order.updateMany.mockReset().mockResolvedValue({ count: 1 });
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Network forbidden");
    }),
  );
});
it("новые сверху, стабильный порядок одинаковых дат, согласованная пагинация", async () => {
  const first = await listManagedOrders();
  const second = await listManagedOrders(2);
  expect(first.orders.map((row) => row.id)).toEqual(
    Array.from({ length: ORDERS_PAGE_SIZE }, (_, i) => 30 - i),
  );
  expect(second.orders[0].id).toBe(18);
  expect(first.total).toBe(30);
  expect(first.orders[0].total).toBe("20.10");
  expect(db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
    isolationLevel: "RepeatableRead",
  });
  expect(db.order.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: ORDERS_PAGE_SIZE,
    }),
  );
});
it("фильтр применяется к count и findMany; выход за диапазон ограничен", async () => {
  const result = await listManagedOrders(9999, "NEW");
  expect(result).toMatchObject({ total: 15, page: 2 });
  expect(result.orders).toHaveLength(3);
  expect(result.orders.every((row) => row.status === "NEW")).toBe(true);
  expect(db.order.count).toHaveBeenCalledWith({ where: { status: "NEW" } });
  expect(db.order.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { status: "NEW" }, skip: 12 }),
  );
  expect((await listManagedOrders(-20)).page).toBe(1);
  expect(await listManagedOrders(1, "IN_PROGRESS")).toMatchObject({
    total: 0,
    page: 1,
    orders: [],
  });
});
it("карточка использует снимки и Decimal, не читает товары и служебный ключ", async () => {
  expect(await getManagedOrder(1)).toMatchObject({
    id: 1,
    total: "20.10",
    items: [{ name: "Снимок товара", price: "10.05", subtotal: "20.10" }],
  });
  const args = db.order.findUnique.mock.calls[0] as unknown[];
  expect(args[0]).toMatchObject({
    where: { id: 1 },
    select: { items: { select: { name: true, price: true } } },
  });
  expect(JSON.stringify(args)).not.toContain("idempotencyKey");
  expect(JSON.stringify(args)).not.toContain("product");
  expect(await getManagedOrder("1")).toBeNull();
});
it.each(["NEW", "IN_PROGRESS", "CONFIRMED", "COMPLETED", "CANCELLED"])(
  "обновляет только статус %s",
  async (status) => {
    const before = JSON.stringify(detail);
    expect(await changeOrderStatus({ id: 1, status })).toEqual({
      success: true,
      data: { status },
    });
    expect(db.order.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: 1 },
      data: { status },
    });
    expect(JSON.stringify(detail)).toBe(before);
  },
);
it("невалидный ввод не пишет; отсутствующая заявка и сбой дают безопасную ошибку", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(
    await changeOrderStatus({ id: 1, status: "NEW", phone: "changed" }),
  ).toMatchObject({ success: false });
  expect(db.order.updateMany).not.toHaveBeenCalled();
  db.order.updateMany.mockResolvedValueOnce({ count: 0 });
  expect(await changeOrderStatus({ id: 42, status: "NEW" })).toMatchObject({
    success: false,
    error: { message: "Заявка не найдена." },
  });
  db.order.updateMany.mockRejectedValueOnce(new Error("Synthetic buyer PII"));
  const result = await changeOrderStatus({ id: 1, status: "NEW" });
  expect(result.success).toBe(false);
  expect(JSON.stringify(result)).not.toContain("PII");
  expect(log).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
