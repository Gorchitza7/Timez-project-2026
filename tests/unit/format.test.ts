import { expect, it } from "vitest";
import { formatModelCount, formatPhone, formatPrice } from "@/lib/format";

it.each([
  [0, "0\u00a0₴"],
  [12000, "12 000\u00a0₴"],
  [1234.56, "1 234,56\u00a0₴"],
  [1.234, "1,23\u00a0₴"],
])("формат цены %s", (value, expected) => {
  expect(formatPrice(value as number)).toBe(expected);
});
it.each([-1, NaN, Infinity, -Infinity])(
  "отклоняет некорректную цену %s",
  (value) => expect(() => formatPrice(value)).toThrow(RangeError),
);
it.each([
  [0, "моделей"],
  [1, "модель"],
  [2, "модели"],
  [4, "модели"],
  [5, "моделей"],
  [11, "моделей"],
  [12, "моделей"],
  [14, "моделей"],
  [21, "модель"],
  [22, "модели"],
  [25, "моделей"],
  [101, "модель"],
  [111, "моделей"],
] as const)("склонение для %s", (count, word) =>
  expect(formatModelCount(count)).toBe(`${count} ${word}`),
);
it.each([-1, 1.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
  "отклоняет некорректное число моделей %s",
  (value) => expect(() => formatModelCount(value)).toThrow(RangeError),
);
it("форматирует украинский номер", () =>
  expect(formatPhone(" +380 (67) 123-45-67 ")).toBe("+380 67 123 45 67"));
