import { orderRequestSchema } from "@/lib/validation/order";
import { createOrder } from "@/server/orders/create-order";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { success: false, error: { code: "INVALID_JSON" } },
      { status: 400, headers },
    );
  }
  const parsed = orderRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { success: false, error: { code: "VALIDATION_ERROR" } },
      { status: 400, headers },
    );
  }
  try {
    const result = await createOrder(parsed.data);
    return Response.json(result, {
      status: result.success ? 201 : 409,
      headers,
    });
  } catch {
    console.error("ORDER_CREATE_FAILED");
    return Response.json(
      { success: false, error: { code: "SERVER_ERROR" } },
      { status: 500, headers },
    );
  }
}
