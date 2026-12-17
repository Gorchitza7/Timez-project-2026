import { expect, test, type Page } from "@playwright/test";
import { availableCards, readStoredCart } from "./support/shop";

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
  test.describe(`6. Оформление заявки — ${width}px, API подменён`, () => {
    test.use({ viewport: { width, height: 900 } });
    test("ошибки полей, сохранение черновика, успех с номером API и удаление отправленных позиций", async ({
      page,
    }) => {
      let submitted: unknown;
      await page.route("**/api/orders", async (route) => {
        expect(route.request().method()).toBe("POST");
        submitted = route.request().postDataJSON();
        await route.fulfill({
          status: 201,
          json: { success: true, data: { orderNumber: "009482" } },
        });
      });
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
      expect(submitted).toBeUndefined();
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
      await page.getByRole("radio", { name: "Telegram", exact: true }).check();
      await page.getByRole("button", { name: "← Корзина" }).click();
      await page.getByRole("button", { name: "Оформить заявку" }).click();
      await expect(
        page.getByRole("textbox", { name: "Имя", exact: true }),
      ).toHaveValue("Тестовый покупатель");
      await page.getByRole("button", { name: "Отправить заявку" }).click();
      await expect(
        page.getByRole("heading", { name: "Заявка №009482 принята" }),
      ).toBeVisible();
      expect(submitted).toMatchObject({ phone: "+380671234567", items });
      await expect.poll(() => readStoredCart(page)).toEqual([]);
      await page.getByRole("button", { name: "Продолжить покупки" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
    test("недоступные позиции: список, возврат, сохранение данных", async ({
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
    test("ошибка сервера сохраняет форму и корзину", async ({ page }) => {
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
