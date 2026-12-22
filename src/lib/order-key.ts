import { z } from "zod";
import { cartItemsSchema, type CartItem } from "./validation/cart";

const storedOrderKeySchema = z.strictObject({
  key: z.uuid(),
  items: cartItemsSchema,
});

/** Сохранённый ключ можно использовать только с тем же составом корзины. */
export function parseStoredOrderKey(
  raw: string | null,
  items: readonly CartItem[],
): string | null {
  try {
    const result = storedOrderKeySchema.safeParse(JSON.parse(raw ?? "null"));
    return result.success &&
      JSON.stringify(result.data.items) === JSON.stringify(items)
      ? result.data.key
      : null;
  } catch {
    return null;
  }
}
