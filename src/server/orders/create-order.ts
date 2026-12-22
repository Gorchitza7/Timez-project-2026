import "server-only";
import type {
  OrderRequest,
  OrderResponse,
  UnavailableOrderItem,
} from "@/lib/validation/order";
import { getDb } from "@/server/db";
import { Prisma } from "@/server/generated/prisma/client";
import { getProductsForOrder } from "@/server/catalog/order-products";
import { notifyNewOrder } from "@/server/integrations/telegram";

const success = (id: number): OrderResponse => ({
  success: true,
  data: { orderNumber: String(id).padStart(4, "0") },
});

export async function createOrder(input: OrderRequest): Promise<OrderResponse> {
  const db = getDb();
  const findExisting = () =>
    db.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
  const existing = await findExisting();
  if (existing) return success(existing.id);

  let result;
  try {
    result = await db.$transaction(
      async (tx) => {
        const products = await getProductsForOrder(
          tx,
          input.items.map((item) => item.productId),
        );
        const byId = new Map(products.map((product) => [product.id, product]));
        const unavailable: UnavailableOrderItem[] = [];
        const items: Prisma.OrderItemCreateWithoutOrderInput[] = [];
        let total = new Prisma.Decimal("0");
        for (const item of input.items) {
          const product = byId.get(item.productId);
          if (!product || product.availability === "OUT_OF_STOCK") {
            unavailable.push({
              productId: item.productId,
              name: product?.name ?? "Удалённый товар",
              reason: product ? "out_of_stock" : "removed",
            });
            continue;
          }
          total = total.plus(product.price.times(item.quantity));
          items.push({
            product: { connect: { id: product.id } },
            name: product.name,
            brandName: product.brand.name,
            price: product.price,
            quantity: item.quantity,
          });
        }
        if (unavailable.length) return { unavailable };
        const order = await tx.order.create({
          data: {
            idempotencyKey: input.idempotencyKey,
            name: input.name,
            phone: input.phone,
            email: input.email || null,
            contactMethod: input.contactMethod,
            city: input.city,
            comment: input.comment || null,
            consentAt: new Date(),
            total,
            items: { create: items },
          },
          select: {
            id: true,
            name: true,
            phone: true,
            total: true,
            items: { select: { name: true, price: true, quantity: true } },
          },
        });
        return { order };
      },
      { maxWait: 10_000, timeout: 10_000 },
    );
  } catch (error) {
    // PostgreSQL откатывает транзакцию при конфликте: читаем победителя снаружи.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const winner = await findExisting();
      if (winner) return success(winner.id);
    }
    throw error;
  }
  if (result.unavailable)
    return {
      success: false,
      error: { code: "UNAVAILABLE_ITEMS", items: result.unavailable },
    };
  // Только после commit. Интеграция перехватывает ошибки и ограничивает время.
  await notifyNewOrder(result.order);
  return success(result.order.id);
}
