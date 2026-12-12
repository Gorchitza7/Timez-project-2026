import {
  CART_MAX_ITEMS,
  CART_MAX_QUANTITY,
  CART_MIN_QUANTITY,
} from "@/lib/constants";
import type { CartItem } from "@/lib/validation/cart";

/** Browser storage is untrusted. Never retain product data or extra fields. */
export function parseStoredCart(value: string | null): CartItem[] {
  if (!value) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const items = new Map<string, CartItem>();
  for (const entry of parsed) {
    if (
      typeof entry !== "object" ||
      entry === null ||
      !("productId" in entry) ||
      typeof entry.productId !== "string" ||
      !entry.productId.trim() ||
      !("quantity" in entry) ||
      typeof entry.quantity !== "number" ||
      !Number.isInteger(entry.quantity) ||
      entry.quantity < CART_MIN_QUANTITY
    )
      continue;
    const productId = entry.productId.trim();
    const previous = items.get(productId);
    if (!previous && items.size >= CART_MAX_ITEMS) continue;
    items.set(productId, {
      productId,
      quantity: Math.min(
        CART_MAX_QUANTITY,
        Math.min(CART_MAX_QUANTITY, entry.quantity) + (previous?.quantity ?? 0),
      ),
    });
  }
  return [...items.values()];
}

export function addCartItem(
  items: readonly CartItem[],
  productId: string,
  quantity: number,
): { items: CartItem[]; message: string | null } {
  const previous = items.find((item) => item.productId === productId);
  if (!previous && items.length >= CART_MAX_ITEMS) {
    return {
      items: [...items],
      message: `В корзине может быть не более ${CART_MAX_ITEMS} разных товаров`,
    };
  }
  const requested = (previous?.quantity ?? 0) + quantity;
  const next = { productId, quantity: Math.min(requested, CART_MAX_QUANTITY) };
  return {
    items: previous
      ? items.map((item) => (item.productId === productId ? next : item))
      : [...items, next],
    message:
      requested > CART_MAX_QUANTITY
        ? `Максимум ${CART_MAX_QUANTITY} шт. одного товара`
        : null,
  };
}
