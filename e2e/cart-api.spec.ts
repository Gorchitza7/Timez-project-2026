import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  cartCheckResponseSchema,
  cartItemsSchema,
} from "../src/lib/validation/cart";
import {
  availableCards,
  cartDialog,
  cartEndpoint,
  cartRows,
  closeCart,
  discoverProduct,
  expectCartItem,
  expectTotal,
  openCart,
  readCard,
  readStoredCart,
  setStoredCart,
} from "./support/shop";

test("5. Ошибка проверки сохраняет корзину; Повторить восстанавливает цены", async ({
  page,
}) => {
  const product = await discoverProduct(page);
  const stored = [{ productId: product.id, quantity: 2 }];
  await setStoredCart(page, stored);
  let attempts = 0;
  await page.route(cartEndpoint, async (route) => {
    attempts += 1;
    if (attempts === 1)
      await route.fulfill({ status: 503, json: { success: false } });
    else await route.continue();
  });
  await openCart(page);
  const dialog = cartDialog(page);
  await expect(dialog.getByRole("alert")).toContainText(
    "Не удалось проверить корзину. Ваши товары сохранены.",
  );
  await expect(cartRows(page)).toHaveCount(1);
  await expect(cartRows(page).getByRole("group")).toHaveText(/^−\s*2\s*\+$/);
  await expect(dialog.getByText(/₴/)).toHaveCount(0);
  await expect(dialog.getByText("Итого", { exact: true })).toHaveCount(0);
  expect(await readStoredCart(page)).toEqual(stored);
  await dialog.getByRole("button", { name: "Повторить", exact: true }).click();
  await expectCartItem(page, product.name, 2, product.cents);
  await expectTotal(page, product.cents * 2);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(await readStoredCart(page)).toEqual(stored);
});

test("5. Недоступный и удалённый товары выделены и исключены из суммы", async ({
  page,
}) => {
  const unavailable = await discoverProduct(page);
  await page.goto("/catalog");
  const secondCard = availableCards(page).nth(1);
  await expect(
    secondCard,
    "Нужны два доступных товара для смешанной корзины",
  ).toBeVisible();
  const available = await readCard(secondCard);
  await secondCard
    .getByRole("button", { name: "Добавить в корзину", exact: true })
    .click();
  await expectTotal(page, unavailable.cents + available.cents);
  const items = await readStoredCart(page);
  expect(items).toHaveLength(2);
  const availableId = items.find(
    (item) => item.productId !== unavailable.id,
  )?.productId;
  if (!availableId) throw new Error("В корзине не найден второй товар");
  const availableName = await cartRows(page)
    .nth(1)
    .getByRole("link")
    .innerText();
  await closeCart(page);
  await page.goto("/");
  const removedId = `e2e-removed-${randomUUID()}`;
  const stored = [
    { productId: unavailable.id, quantity: 2 },
    { productId: availableId, quantity: 3 },
    { productId: removedId, quantity: 1 },
  ];
  await setStoredCart(page, stored);
  await page.route(cartEndpoint, async (route) => {
    const requestBody: unknown = route.request().postDataJSON();
    expect(cartItemsSchema.parse(requestBody)).toEqual(stored);
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    const body: unknown = await response.json();
    const json = cartCheckResponseSchema.parse(body);
    json.data.items = json.data.items.map((item) => {
      if (item.productId === removedId)
        return {
          ...item,
          status: "removed" as const,
          product: null,
          lineTotal: null,
        };
      if (item.productId !== unavailable.id) return item;
      if (!item.product) throw new Error("Товар отсутствует до подмены ответа");
      return {
        ...item,
        status: "out_of_stock" as const,
        product: { ...item.product, availability: "OUT_OF_STOCK" as const },
        lineTotal: null,
      };
    });
    json.data.total = (available.cents * 3) / 100;
    await route.fulfill({ response, json });
  });
  await openCart(page);
  await expect(cartDialog(page).getByRole("alert")).toHaveText(
    "Некоторые товары недоступны и не входят в итоговую сумму. Удалите их из корзины.",
  );
  await expect(cartRows(page)).toHaveCount(3);
  const unavailableRow = cartRows(page).filter({
    has: page.getByRole("link", { name: unavailable.name, exact: true }),
  });
  const removedRow = cartRows(page).filter({
    has: page.getByText("Товар больше недоступен", { exact: true }),
  });
  const availableRow = cartRows(page).filter({
    has: page.getByRole("link", { name: availableName, exact: true }),
  });
  await expect(
    unavailableRow.getByText("Нет в наличии", { exact: true }),
  ).toBeVisible();
  await expect(
    removedRow.getByRole("heading", { name: /^Удалённый товар/ }),
  ).toBeVisible();
  await expect(removedRow.getByRole("link")).toHaveCount(0);
  await expect(removedRow.getByText(/₴/)).toHaveCount(0);
  await expect(
    unavailableRow.getByRole("paragraph").filter({ hasText: /₴/ }),
  ).toHaveCount(1);
  await expect(
    unavailableRow.getByRole("paragraph").filter({ hasText: /₴/ }),
  ).toContainText("/ шт.");
  await expectCartItem(page, availableName, 3, available.cents);
  await expectTotal(page, available.cents * 3);
  // Compare computed presentation, without depending on class names or fixed colours.
  const normalBackground = await availableRow.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  const warningBackground = await unavailableRow.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  expect(warningBackground).not.toBe(normalBackground);
  await expect(removedRow).toHaveCSS("background-color", warningBackground);
  expect(await readStoredCart(page)).toEqual(stored);
});
