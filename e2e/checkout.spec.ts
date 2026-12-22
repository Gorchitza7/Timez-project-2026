import { expect, test, type Page } from "@playwright/test";
import { availableCards, readStoredCart } from "./support/shop";
import { test as realTest } from "./support/order-test";
import { orderMarker, readTestOrder } from "./support/orders";
import { orderResponseSchema } from "../src/lib/validation/order";
import { ORDER_KEY_STORAGE_KEY } from "../src/lib/constants";

async function checkout(page: Page) {
  await page.goto("/catalog");
  const card = availableCards(page).first();
  await card
    .getByRole("button", { name: "Добавить в корзину", exact: true })
    .click();
  await page.getByRole("button", { name: "Оформить заявку" }).click();
  await expect(
    page.getByRole("dialog", { name: "Оформление заявки" }),
  ).toBeVisible();
  return readStoredCart(page);
}
async function fill(page: Page) {
  await page
    .getByRole("textbox", { name: "Имя", exact: true })
    .fill("Тестовый покупатель");
  await page
    .getByRole("textbox", { name: "Телефон", exact: true })
    .fill("(067) 123-45-67");
  await page.getByRole("textbox", { name: "Город", exact: true }).fill("Киев");
  await page.getByRole("radio", { name: "Telegram", exact: true }).check();
  await page.getByRole("checkbox", { name: /Я согласен на обработку/ }).check();
}

for (const width of [375, 1440]) {
  test.describe(`6. Оформление заявки — ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });
    realTest(
      "реальный API/БД: ошибки полей, черновик, успех, снимки, повтор ключа и очистка корзины",
      async ({ page, orders }) => {
        const items = await checkout(page);
        await page.getByRole("button", { name: "Отправить заявку" }).click();
        await expect(
          page.getByRole("textbox", { name: "Имя", exact: true }),
        ).toBeFocused();
        await expect(
          page.getByRole("textbox", { name: "Имя", exact: true }),
        ).toHaveAttribute("aria-invalid", "true");
        await expect(
          page.getByRole("textbox", { name: "Телефон", exact: true }),
        ).toHaveAccessibleDescription(
          "Введите корректный украинский номер телефона",
        );
        await expect(page.getByRole("radiogroup")).toHaveAttribute(
          "aria-invalid",
          "true",
        );
        expect(orders.submitted).toHaveLength(0);
        await fill(page);
        await page.getByRole("radio", { name: "Email", exact: true }).check();
        await page.getByRole("button", { name: "Отправить заявку" }).click();
        await expect(
          page.getByRole("textbox", { name: "Email", exact: true }),
        ).toBeFocused();
        await expect(
          page.getByRole("textbox", { name: "Email", exact: true }),
        ).toHaveAccessibleDescription(
          "Введите email для выбранного способа связи",
        );
        await page
          .getByRole("radio", { name: "Telegram", exact: true })
          .check();
        await page.getByRole("button", { name: "← Корзина" }).click();
        await page.getByRole("button", { name: "Оформить заявку" }).click();
        await expect(
          page.getByRole("textbox", { name: "Имя", exact: true }),
        ).toHaveValue("Тестовый покупатель");
        await page
          .getByRole("textbox", { name: "Комментарий", exact: true })
          .fill(orderMarker(process.env.TIMEZ_E2E_RUN_ID!));
        const [response] = await Promise.all([
          page.waitForResponse(
            (response) =>
              response.url().endsWith("/api/orders") &&
              response.request().method() === "POST",
          ),
          page.getByRole("button", { name: "Отправить заявку" }).click(),
        ]);
        expect(response.status()).toBe(201);
        const result = orderResponseSchema.parse(await response.json());
        if (!result.success) throw new Error("E2E: заявка не принята.");
        await expect(
          page.getByRole("heading", {
            name: `Заявка №${result.data.orderNumber} принята`,
          }),
        ).toBeVisible();
        expect(orders.submitted).toHaveLength(1);
        const submitted = orders.submitted[0];
        expect(submitted).toMatchObject({ phone: "+380671234567", items });
        const saved = await readTestOrder(
          process.env.TIMEZ_E2E_RUN_ID!,
          submitted.idempotencyKey,
        );
        expect(saved).not.toBeNull();
        if (!saved) throw new Error("E2E: нет сохранённой заявки.");
        expect(String(saved.id).padStart(4, "0")).toBe(result.data.orderNumber);
        expect(saved).toMatchObject({
          name: "Тестовый покупатель",
          phone: "+380671234567",
          city: "Киев",
          contactMethod: "TELEGRAM",
          status: "NEW",
          email: null,
          comment: submitted.comment,
        });
        expect(saved.consentAt).toBeInstanceOf(Date);
        expect(saved.items).toHaveLength(items.length);
        for (const item of saved.items) {
          expect(item.product).not.toBeNull();
          expect(item.name).toBe(item.product?.name);
          expect(item.brandName).toBe(item.product?.brand.name);
          expect(item.price.toString()).toBe(item.product?.price.toString());
          expect(item.quantity).toBe(
            items.find((entry) => entry.productId === item.productId)?.quantity,
          );
        }
        const expectedTotal = saved.items.reduce(
          (sum, item) => sum.plus(item.price.times(item.quantity)),
          saved.total.minus(saved.total),
        );
        expect(saved.total.toString()).toBe(expectedTotal.toString());
        // Ключ зарегистрирован до первого POST; повтор использует ту же запись манифеста.
        const repeated = await page.request.post("/api/orders", {
          data: submitted,
        });
        expect(repeated.status()).toBe(201);
        expect(await repeated.json()).toEqual(result);
        const afterRepeat = await readTestOrder(
          process.env.TIMEZ_E2E_RUN_ID!,
          submitted.idempotencyKey,
        );
        expect(afterRepeat?.id).toBe(saved.id);
        expect(afterRepeat?.items.map((item) => item.id).sort()).toEqual(
          saved.items.map((item) => item.id).sort(),
        );
        await expect.poll(() => readStoredCart(page)).toEqual([]);
        expect(
          await page.evaluate(
            (key) => localStorage.getItem(key),
            ORDER_KEY_STORAGE_KEY,
          ),
        ).toBeNull();
        await page.getByRole("button", { name: "Продолжить покупки" }).click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      },
    );
    test("подмена отказа API: недоступные позиции, список, возврат, сохранение данных", async ({
      page,
    }) => {
      const items = await checkout(page);
      await page.route("**/api/orders", async (route) => {
        await route.fulfill({
          status: 409,
          json: {
            success: false,
            error: {
              code: "UNAVAILABLE_ITEMS",
              items: [
                {
                  productId: items[0].productId,
                  name: "Позиция из ответа API",
                  reason: "out_of_stock",
                },
              ],
            },
          },
        });
      });
      await fill(page);
      await page.getByRole("button", { name: "Отправить заявку" }).click();
      await expect(
        page
          .getByRole("dialog", { name: "Оформление заявки" })
          .getByRole("alert"),
      ).toContainText("Позиция из ответа API — нет в наличии");
      expect(await readStoredCart(page)).toEqual(items);
      await page.getByRole("button", { name: "Вернуться в корзину" }).click();
      await page.getByRole("button", { name: "Оформить заявку" }).click();
      await expect(
        page.getByRole("textbox", { name: "Имя", exact: true }),
      ).toHaveValue("Тестовый покупатель");
    });
    test("подмена отказа API: ошибка сервера сохраняет форму и корзину", async ({
      page,
    }) => {
      await page.route("**/api/orders", (route) =>
        route.fulfill({
          status: 500,
          json: { success: false, error: { code: "SERVER_ERROR" } },
        }),
      );
      const items = await checkout(page);
      await fill(page);
      await page.getByRole("button", { name: "Отправить заявку" }).click();
      await expect(
        page.getByText("Не удалось отправить заявку, попробуйте позже", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("textbox", { name: "Имя", exact: true }),
      ).toHaveValue("Тестовый покупатель");
      await expect(
        page.getByRole("button", { name: "Отправить заявку" }),
      ).toBeEnabled();
      expect(await readStoredCart(page)).toEqual(items);
    });
  });
}
