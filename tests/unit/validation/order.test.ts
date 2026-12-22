import { describe, expect, it } from "vitest";
import {
  orderFormSchema,
  orderRequestSchema,
  orderResponseSchema,
} from "@/lib/validation/order";

const valid = {
  name: " Анна ",
  phone: "067 123-45-67",
  city: " Киев ",
  contactMethod: "CALL",
  email: "",
  comment: " Вечером ",
  consent: true,
};

describe("заявка: единая схема", () => {
  it.each([
    "+380671234567",
    "380671234567",
    "0671234567",
    "+380 (67) 123-45-67",
    "(067) 123 45 67",
  ])("нормализует %s", (phone) => {
    expect(orderFormSchema.parse({ ...valid, phone }).phone).toBe(
      "+380671234567",
    );
  });
  it("обрезает пробелы и разрешает пустые необязательные поля", () => {
    expect(orderFormSchema.parse(valid)).toMatchObject({
      name: "Анна",
      city: "Киев",
      comment: "Вечером",
    });
    expect(
      orderFormSchema.safeParse({
        ...valid,
        email: undefined,
        comment: undefined,
      }).success,
    ).toBe(true);
  });
  it.each([
    "",
    "123",
    "+48123456789",
    "+3806712345678",
    "067letters1234567",
    "++380671234567",
  ])("отклоняет телефон %s", (phone) => {
    expect(orderFormSchema.safeParse({ ...valid, phone }).success).toBe(false);
  });
  it.each([
    { name: "  " },
    { city: " " },
    { name: "а".repeat(101) },
    { city: "а".repeat(101) },
    { comment: "а".repeat(2001) },
    { contactMethod: "" },
    { contactMethod: "SMS" },
    { consent: false },
    { consent: undefined },
    { consent: "true" },
    { email: "wrong" },
    { email: "а".repeat(255) },
  ])("отклоняет неверное поле %j", (fields) => {
    expect(orderFormSchema.safeParse({ ...valid, ...fields }).success).toBe(
      false,
    );
  });
  it("требует email именно для Email; ошибка привязана к полю", () => {
    for (const contactMethod of ["CALL", "TELEGRAM", "VIBER"]) {
      expect(
        orderFormSchema.safeParse({ ...valid, contactMethod }).success,
      ).toBe(true);
    }
    const result = orderFormSchema.safeParse({
      ...valid,
      contactMethod: "EMAIL",
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: ["email"] })]),
      );
    expect(
      orderFormSchema.parse({
        ...valid,
        contactMethod: "EMAIL",
        email: " test@example.com ",
      }).email,
    ).toBe("test@example.com");
  });
  it("контракт запроса сохраняет проверку полей и ограничивает позиции", () => {
    const request = {
      ...valid,
      idempotencyKey: "12345678-1234-4123-8123-123456789abc",
      items: [{ productId: "a", quantity: 2 }],
    };
    expect(orderRequestSchema.parse(request).phone).toBe("+380671234567");
    expect(
      orderRequestSchema.safeParse({ ...request, contactMethod: "EMAIL" })
        .success,
    ).toBe(false);
    expect(
      orderRequestSchema.safeParse({ ...request, items: [] }).success,
    ).toBe(false);
    expect(
      orderRequestSchema.safeParse({
        ...request,
        items: [{ productId: "a", quantity: 0 }],
      }).success,
    ).toBe(false);
    expect(orderRequestSchema.safeParse({ ...request, total: 1 }).success).toBe(
      false,
    );
  });
  it("успех требует номер из API", () => {
    expect(
      orderResponseSchema.safeParse({ success: true, data: {} }).success,
    ).toBe(false);
    expect(
      orderResponseSchema.parse({
        success: true,
        data: { orderNumber: "007389" },
      }),
    ).toMatchObject({ data: { orderNumber: "007389" } });
  });
});
