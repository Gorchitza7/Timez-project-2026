import { expect, test } from "@playwright/test";
import {
  availableCards,
  cartRows,
  expectCartItem,
  expectTotal,
  readCard,
} from "./support/shop";

test("1. Главная → каталог → товар → корзина: название, количество и сумма", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "В каталог", exact: true }).click();
  await expect(page).toHaveURL(/\/catalog$/);
  const card = availableCards(page).first();
  const product = await readCard(card);
  await card.getByRole("heading").getByRole("link").click();
  await expect(page).toHaveURL(new URL(product.href, page.url()).href);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  await expect(heading).not.toHaveText("Загрузка товара");
  const name = await heading.innerText();
  const details = page.getByRole("region", { name, exact: true });
  await details
    .getByRole("button", { name: "Добавить в корзину", exact: true })
    .click();
  await expectTotal(page, product.cents);
  await expect(cartRows(page)).toHaveCount(1);
  await expectCartItem(page, name, 1, product.cents);
});
