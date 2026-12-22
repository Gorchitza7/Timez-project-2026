import { beforeEach, expect, it, vi } from "vitest";
import {
  formatOrderMessages,
  notifyNewOrder,
} from "@/server/integrations/telegram";
import { notification } from "../support/order-db";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("Unexpected network"))),
  );
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:synthetic-token");
  vi.stubEnv("TELEGRAM_CHAT_ID", "-123");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
it("формирует точный шаблон ТЗ, номер и десятичные суммы", () => {
  expect(formatOrderMessages(notification())).toEqual([
    "Новая заявка №0012\nИмя: Тестовый покупатель\nТелефон: +380671234567\n\nТовары:\n1. Часы A — 3 × 12,34 ₴ = 37,02 ₴\n2. Часы B — 2 × 10,00 ₴ = 20,00 ₴\n\nИтого: 57,02 ₴",
  ]);
});
it("экранирует HTML во всех динамических полях без двойного разбора", () => {
  const order = notification();
  order.name = '<b>Имя & "тест"</b>';
  order.phone = "<>&";
  order.items[0].name = '<a href="url">&amp;</a>';
  const text = formatOrderMessages(order).join("");
  expect(text).toContain("&lt;b&gt;Имя &amp; &quot;тест&quot;&lt;/b&gt;");
  expect(text).toContain("Телефон: &lt;&gt;&amp;");
  expect(text).toContain("&lt;a href=&quot;url&quot;&gt;&amp;amp;&lt;/a&gt;");
  expect(text).not.toContain("<");
});
it("большая корзина сохраняется целиком без разрыва emoji/HTML entities", () => {
  const order = notification();
  order.items = Array.from({ length: 50 }, (_, index) => ({
    ...order.items[0],
    name: `Товар ${index} ${"<>&🕒".repeat(50)}`,
  }));
  const messages = formatOrderMessages(order);
  expect(messages.length).toBeGreaterThan(1);
  const decode = (text: string) =>
    text
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&amp;", "&");
  for (const message of messages) {
    expect(decode(message).length).toBeLessThanOrEqual(4000);
    expect(decode(message).isWellFormed()).toBe(true);
    expect(message.replace(/&(amp|lt|gt|quot);/g, "")).not.toContain("&");
  }
  const combined = messages.map(decode).join("");
  order.items.forEach((item, index) =>
    expect(combined).toContain(`${index + 1}. ${item.name}`),
  );
  expect(combined).toContain("Итого: 57,02 ₴");
});
it("отправляет POST с HTML и AbortSignal, таймер очищается при успехе", async () => {
  vi.useFakeTimers();
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal("fetch", send);
  await notifyNewOrder(notification());
  expect(send).toHaveBeenCalledExactlyOnceWith(
    "https://api.telegram.org/bot123:synthetic-token/sendMessage",
    expect.objectContaining({
      method: "POST",
      cache: "no-store",
      signal: expect.any(AbortSignal),
    }),
  );
  expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toEqual({
    chat_id: "-123",
    parse_mode: "HTML",
    text: formatOrderMessages(notification())[0],
  });
  expect(vi.getTimerCount()).toBe(0);
  expect(console.error).not.toHaveBeenCalled();
});
it("повреждённый ответ не выводится в журнал", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(new Response("secret raw response", { status: 200 })),
  );
  await expect(notifyNewOrder(notification())).resolves.toBeUndefined();
  expect(console.error).toHaveBeenCalledExactlyOnceWith(
    "TELEGRAM_DELIVERY_FAILED",
    { orderNumber: 12 },
  );
});
it.each(["production", "development", "test"])(
  "нет конфигурации в %s: один безопасный журнал на процесс, приём не блокируется",
  async (environment) => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", environment);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    vi.stubEnv("TELEGRAM_CHAT_ID", "");
    const { getTelegramEnv } = await import("@/server/env");
    expect(getTelegramEnv()).toBeNull();
    expect(getTelegramEnv()).toBeNull();
    const expected =
      environment === "production" ? console.error : console.warn;
    const other = environment === "production" ? console.warn : console.error;
    expect(expected).toHaveBeenCalledExactlyOnceWith(
      "TELEGRAM_CONFIGURATION_MISSING_OR_INVALID",
    );
    expect(other).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);
it.each([
  ["", "-123"],
  ["123:synthetic-token", ""],
  ["bad/token?secret", "-123"],
  ["123:synthetic-token", "bad/chat"],
])(
  "частичная или неверная конфигурация не вызывает сеть %#",
  async (token, chatId) => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", token);
    vi.stubEnv("TELEGRAM_CHAT_ID", chatId);
    await expect(notifyNewOrder(notification())).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  },
);
