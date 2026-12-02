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
