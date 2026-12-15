import { expect, it } from "vitest";
import { shopInfoSchema } from "@/lib/validation/shop-info";

const base = {
  title: "TIMEZ",
  text: "",
  images: [],
  contacts: {
    phone: "",
    email: "",
    address: "",
    workingHours: "",
    telegram: "",
    instagram: "",
  },
};
it("принимает незаполненные необязательные контакты", () =>
  expect(shopInfoSchema.safeParse(base).success).toBe(true));
it("принимает заполненные контакты", () => {
  expect(
    shopInfoSchema.safeParse({
      ...base,
      contacts: {
        ...base.contacts,
        email: "shop@example.test",
        telegram: "https://t.me/example",
        instagram: "https://instagram.com/example",
      },
    }).success,
  ).toBe(true);
});
it.each([
  { email: "broken" },
  { telegram: "not a url" },
  { instagram: 10 },
  { unknown: "value" },
])("отклоняет неверные контакты %#", (value) => {
  expect(
    shopInfoSchema.safeParse({
      ...base,
      contacts: { ...base.contacts, ...value },
    }).success,
  ).toBe(false);
});
it("отклоняет пустой путь изображения и лишние поля", () => {
  expect(shopInfoSchema.safeParse({ ...base, images: [""] }).success).toBe(
    false,
  );
  expect(shopInfoSchema.safeParse({ ...base, secret: true }).success).toBe(
    false,
  );
});
