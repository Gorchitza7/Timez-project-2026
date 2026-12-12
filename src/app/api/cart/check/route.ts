import { cartItemsSchema } from "@/lib/validation/cart";
import {
  buildCartCheckResult,
  getProductsForCart,
} from "@/server/catalog/products";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        success: false,
        error: { code: "INVALID_JSON", message: "Некорректные данные корзины" },
      },
      { status: 400, headers },
    );
  }
  const parsed = cartItemsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Проверьте состав корзины",
          fields: parsed.error.issues.map(({ path, message }) => ({
            path,
            message,
          })),
        },
      },
      { status: 400, headers },
    );
  }
  try {
    const products = await getProductsForCart(
      parsed.data.map((item) => item.productId),
    );
    return Response.json(
      { success: true, data: buildCartCheckResult(parsed.data, products) },
      { headers },
    );
  } catch {
    return Response.json(
      {
        success: false,
        error: {
          code: "CART_CHECK_FAILED",
          message: "Не удалось проверить корзину. Попробуйте ещё раз.",
        },
      },
      { status: 500, headers },
    );
  }
}
