import "server-only";
import { TELEGRAM_TIMEOUT_MS } from "@/lib/constants";
import { getTelegramEnv } from "@/server/env";
import type { Prisma } from "@/server/generated/prisma/client";

export interface NewOrderNotification {
  id: number;
  name: string;
  phone: string;
  total: Prisma.Decimal;
  items: { name: string; price: Prisma.Decimal; quantity: number }[];
}

function money(value: Prisma.Decimal): string {
  const [integer, fraction] = value.toFixed(2).split(".");
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${fraction}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function formatOrderMessages(order: NewOrderNotification): string[] {
  const text = [
    `Новая заявка №${String(order.id).padStart(4, "0")}`,
    `Имя: ${order.name}`,
    `Телефон: ${order.phone}`,
    "",
    "Товары:",
    ...order.items.map(
      (item, index) =>
        `${index + 1}. ${item.name} — ${item.quantity} × ${money(item.price)} ₴ = ${money(item.price.times(item.quantity))} ₴`,
    ),
    "",
    `Итого: ${money(order.total)} ₴`,
  ].join("\n");
  // Telegram ограничивает текст после разбора HTML. Не режем emoji и entities.
  const chunks: string[] = [];
  let chunk = "";
  for (const character of text) {
    if (chunk.length + character.length > 4000) {
      chunks.push(escapeHtml(chunk));
      chunk = "";
    }
    chunk += character;
  }
  if (chunk) chunks.push(escapeHtml(chunk));
  return chunks;
}

export async function notifyNewOrder(
  order: NewOrderNotification,
): Promise<void> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const env = getTelegramEnv();
    if (!env) return;
    timer = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS);
    for (const text of formatOrderMessages(order)) {
      const response = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: env.TELEGRAM_CHAT_ID,
            text,
            parse_mode: "HTML",
          }),
          signal: controller.signal,
          cache: "no-store",
        },
      );
      if (!response.ok) throw new Error("Telegram rejected request");
      const body: unknown = await response.json();
      if (
        !body ||
        typeof body !== "object" ||
        !("ok" in body) ||
        body.ok !== true
      ) {
        throw new Error("Telegram rejected message");
      }
    }
  } catch {
    // Не выводим исключение, URL, тело ответа, токен или данные покупателя.
    console.error(
      controller.signal.aborted
        ? "TELEGRAM_TIMEOUT"
        : "TELEGRAM_DELIVERY_FAILED",
      { orderNumber: order.id },
    );
  } finally {
    clearTimeout(timer);
  }
}
