import { test as base, expect } from "@playwright/test";
import type { OrderRequest } from "../../src/lib/validation/order";
import {
  assertOrdersTestServer,
  cleanupTestOrder,
  registerOrderRequest,
} from "./orders";

interface OrdersFixture {
  orders: { submitted: OrderRequest[] };
}

export const test = base.extend<OrdersFixture>({
  orders: async ({ page }, runTest, testInfo) => {
    assertOrdersTestServer(testInfo.config, process.env);
    const runId = process.env.TIMEZ_E2E_RUN_ID!;
    const submitted: OrderRequest[] = [];
    const pending: Promise<void>[] = [];
    // Реальный сервер получает исходный запрос. Подмены статуса/тела ответа нет.
    await page.route("**/api/orders", (route) => {
      const forward = async () => {
        try {
          const input = await registerOrderRequest(
            runId,
            route.request().postDataJSON(),
          );
          submitted.push(input);
          const response = await route.fetch({ timeout: 30_000 });
          await route.fulfill({ response });
        } catch {
          // Ошибка регистрации не должна оставить запрос для автоматического продолжения.
          await route.abort("failed").catch(() => {});
          throw new Error(
            "E2E: регистрация или отправка тестовой заявки не завершена.",
          );
        }
      };
      const task = forward();
      pending.push(task);
      return task;
    });
    try {
      await runTest({ submitted });
    } finally {
      // Дожидаемся реального ответа, в том числе при падении UI-проверки.
      const outcomes = await Promise.allSettled(pending);
      await page.unrouteAll({ behavior: "wait" });
      const cleanup = await Promise.allSettled(
        submitted.map((input) => cleanupTestOrder(runId, input.idempotencyKey)),
      );
      if (
        outcomes.some((result) => result.status === "rejected") ||
        cleanup.some((result) => result.status === "rejected")
      ) {
        throw new Error(
          "E2E: запрос/очистка завершились с ошибкой; проверьте сохранённые манифесты order в .e2e-state.",
        );
      }
    }
  },
});
export { expect };
