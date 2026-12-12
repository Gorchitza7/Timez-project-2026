import { z } from "zod";
import {
  Availability,
  CART_MAX_ITEMS,
  CART_MAX_QUANTITY,
  CART_MIN_QUANTITY,
} from "@/lib/constants";

export const cartItemSchema = z.strictObject({
  productId: z.string().trim().min(1),
  quantity: z.int().min(CART_MIN_QUANTITY).max(CART_MAX_QUANTITY),
});

export const cartItemsSchema = z
  .array(cartItemSchema)
  .max(CART_MAX_ITEMS)
  .superRefine((items, context) => {
    const ids = new Set<string>();
    items.forEach((item, index) => {
      if (ids.has(item.productId)) {
        context.addIssue({
          code: "custom",
          path: [index, "productId"],
          message: "Товар уже есть в корзине",
        });
      }
      ids.add(item.productId);
    });
  });

const cartProductSchema = z.strictObject({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  imageSrc: z.string().min(1).nullable(),
  price: z.number().nonnegative(),
  availability: z.enum(Availability),
});

export const checkedCartItemSchema = z.discriminatedUnion("status", [
  cartItemSchema.extend({
    status: z.literal("ok"),
    product: cartProductSchema,
    lineTotal: z.number().nonnegative(),
  }),
  cartItemSchema.extend({
    status: z.literal("out_of_stock"),
    product: cartProductSchema,
    lineTotal: z.null(),
  }),
  cartItemSchema.extend({
    status: z.literal("removed"),
    product: z.null(),
    lineTotal: z.null(),
  }),
]);

export const cartCheckResponseSchema = z.strictObject({
  success: z.literal(true),
  data: z.strictObject({
    items: z.array(checkedCartItemSchema).max(CART_MAX_ITEMS),
    total: z.number().nonnegative(),
  }),
});

export type CartItem = z.infer<typeof cartItemSchema>;
export type CartProduct = z.infer<typeof cartProductSchema>;
export type CheckedCartItem = z.infer<typeof checkedCartItemSchema>;
export type CartCheckData = z.infer<typeof cartCheckResponseSchema>["data"];
