export const POPULAR_MODELS_LIMIT = 6;
export const CATALOG_PAGE_SIZE = 12;
export const ORDERS_PAGE_SIZE = 12;
export const orderStatusLabels = {
  NEW: "Новая",
  IN_PROGRESS: "В обработке",
  CONFIRMED: "Подтверждена",
  COMPLETED: "Завершена",
  CANCELLED: "Отменена",
} as const;

export const CART_MIN_QUANTITY = 1;
export const CART_MAX_QUANTITY = 10;
export const CART_MAX_ITEMS = 50;
export const CART_STORAGE_KEY = "timez-cart";
export const ORDER_KEY_STORAGE_KEY = "timez-order-key";
export const TELEGRAM_TIMEOUT_MS = 5_000;
export const CART_CHECK_DELAY_MS = 300;
export const ADMIN_SESSION_COOKIE = "timez-admin";
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;
export const ADMIN_LOGIN_ATTEMPTS = 10;
export const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;
export const ADMIN_BCRYPT_ROUNDS = 12;
export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const STORAGE_TIMEOUT_MS = 15_000;
export const IMAGE_UPLOAD_TIMEOUT_MS = 60_000;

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
