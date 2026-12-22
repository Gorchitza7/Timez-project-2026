import { z } from "zod";
import { cartItemsSchema } from "./cart";

export const contactMethods = ["CALL", "TELEGRAM", "VIBER", "EMAIL"] as const;
export const contactMethodLabels: Record<
  (typeof contactMethods)[number],
  string
> = {
  CALL: "Звонок",
  TELEGRAM: "Telegram",
  VIBER: "Viber",
  EMAIL: "Email",
};
export const consentText =
  "Я согласен на обработку персональных данных для обработки заявки";
export const orderErrorMessage =
  "Не удалось отправить заявку, попробуйте позже";

const phoneSchema = z
  .string()
  .trim()
  .max(40, "Телефон слишком длинный")
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .refine(
    (value) => /^(?:\+380|380|0)\d{9}$/.test(value),
    "Введите корректный украинский номер телефона",
  )
  .transform((value) =>
    value.startsWith("+")
      ? value
      : value.startsWith("380")
        ? `+${value}`
        : `+38${value}`,
  );

/** Общая валидация формы и POST /api/orders. */
export const orderFormSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, "Введите имя")
      .max(100, "Имя — не более 100 символов"),
    phone: phoneSchema,
    email: z
      .string()
      .trim()
      .max(254, "Email — не более 254 символов")
      .refine(
        (value) => value === "" || z.email().safeParse(value).success,
        "Введите корректный email",
      )
      .optional(),
    contactMethod: z.enum(contactMethods, { error: "Выберите способ связи" }),
    city: z
      .string()
      .trim()
      .min(1, "Введите город")
      .max(100, "Город — не более 100 символов"),
    comment: z
      .string()
      .trim()
      .max(2000, "Комментарий — не более 2000 символов")
      .optional(),
    consent: z
      .boolean()
      .refine(
        (value) => value,
        "Необходимо согласие на обработку персональных данных",
      ),
  })
  .superRefine((value, context) => {
    if (value.contactMethod === "EMAIL" && !value.email) {
      context.addIssue({
        code: "custom",
        path: ["email"],
        message: "Введите email для выбранного способа связи",
      });
    }
  });

export type OrderFormData = z.infer<typeof orderFormSchema>;
export type OrderDraft = Omit<
  Required<z.input<typeof orderFormSchema>>,
  "contactMethod"
> & {
  contactMethod: OrderFormData["contactMethod"] | "";
};
export const emptyOrderDraft: OrderDraft = {
  name: "",
  phone: "",
  email: "",
  contactMethod: "",
  city: "",
  comment: "",
  consent: false,
};

// Prices and totals are never sent; the server calculates them from the database.
export const orderRequestSchema = orderFormSchema.safeExtend({
  idempotencyKey: z.uuid(),
  items: cartItemsSchema.refine((items) => items.length > 0, "Корзина пуста"),
});

const unavailableOrderItemSchema = z.strictObject({
  productId: z.string().min(1),
  name: z.string().trim().min(1),
  reason: z.enum(["out_of_stock", "removed"]),
});

/** 201: новая или повторная заявка; 400: ввод; 409: наличие; 500: сбой. */
export const orderResponseSchema = z.union([
  z.strictObject({
    success: z.literal(true),
    data: z.strictObject({ orderNumber: z.string().regex(/^\d{1,20}$/) }),
  }),
  z.strictObject({
    success: z.literal(false),
    error: z.strictObject({
      code: z.literal("UNAVAILABLE_ITEMS"),
      items: z.array(unavailableOrderItemSchema).min(1),
    }),
  }),
  z.strictObject({
    success: z.literal(false),
    error: z.strictObject({
      code: z.enum(["INVALID_JSON", "VALIDATION_ERROR", "SERVER_ERROR"]),
    }),
  }),
]);
export type OrderRequest = z.infer<typeof orderRequestSchema>;
export type OrderResponse = z.infer<typeof orderResponseSchema>;
export type UnavailableOrderItem = z.infer<typeof unavailableOrderItemSchema>;
