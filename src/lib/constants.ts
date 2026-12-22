export const POPULAR_MODELS_LIMIT = 6;
export const CATALOG_PAGE_SIZE = 12;

export const CART_MIN_QUANTITY = 1;
export const CART_MAX_QUANTITY = 10;
export const CART_MAX_ITEMS = 50;
export const CART_STORAGE_KEY = "timez-cart";
export const ORDER_KEY_STORAGE_KEY = "timez-order-key";
export const TELEGRAM_TIMEOUT_MS = 5_000;
export const CART_CHECK_DELAY_MS = 300;

export const Availability = {
  IN_STOCK: "IN_STOCK",
  ON_ORDER: "ON_ORDER",
  OUT_OF_STOCK: "OUT_OF_STOCK",
} as const;

export type Availability = (typeof Availability)[keyof typeof Availability];

export const availabilityLabels: Record<Availability, string> = {
  IN_STOCK: "В наличии",
  ON_ORDER: "Под заказ",
  OUT_OF_STOCK: "Нет в наличии",
};
