import type { z } from "zod";
import type { productDataSchema } from "@/lib/validation/product";
import type {
  CartProduct,
  CartItem,
  CartCheckData,
} from "@/lib/validation/cart";

export type ProductData = z.infer<typeof productDataSchema>;

// Synthetic fixtures, never product specifications for publication.
export function product(
  id = "a",
  overrides: Partial<ProductData> = {},
): ProductData {
  return {
    id,
    slug: `fixture-${id}`,
    name: `Тестовый товар ${id}`,
    brandSlug: "casio",
    categorySlug: "digital",
    price: 100,
    availability: "IN_STOCK",
    description: "",
    characteristics: [],
    photos: [],
    ...overrides,
  };
}

export function cartProduct(
  id = "a",
  overrides: Partial<CartProduct> = {},
): CartProduct {
  return {
    id,
    slug: `fixture-${id}`,
    name: `Тестовый товар ${id}`,
    imageSrc: null,
    price: 100,
    availability: "IN_STOCK",
    ...overrides,
  };
}

// Test API fixture, intentionally independent of the production calculator.
export function cartResponse(
  items: CartItem[],
  price = 100,
): { success: true; data: CartCheckData } {
  return {
    success: true,
    data: {
      items: items.map((item) => ({
        ...item,
        status: "ok",
        product: cartProduct(item.productId, { price }),
        lineTotal: price * item.quantity,
      })),
      total: items.reduce((sum, item) => sum + price * item.quantity, 0),
    },
  };
}
