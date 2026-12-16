import { expect, test } from "@playwright/test";
import {
  cartDialog,
  cartRows,
  closeCart,
  discoverProduct,
  expectCartItem,
  expectTotal,
  openCart,
  readStoredCart,
  setStoredCart,
} from "./support/shop";

test("3. Корзина сохраняется после перезагрузки; −/+, пределы и удаление", async ({
  page,
}) => {
  const product = await discoverProduct(page);
  await setStoredCart(page, [{ productId: product.id, quantity: 9 }]);
  await openCart(page);
  await expectCartItem(page, product.name, 9, product.cents);
  await expectTotal(page, product.cents * 9);
  const row = cartRows(page);
  const increase = row.getByRole("button", { name: /^Увеличить количество:/ });
  const decrease = row.getByRole("button", { name: /^Уменьшить количество:/ });
  await increase.click();
  await expectCartItem(page, product.name, 10, product.cents);
  await expectTotal(page, product.cents * 10);
  await expect(increase).toBeDisabled();
  await expect
    .poll(() => readStoredCart(page))
    .toEqual([{ productId: product.id, quantity: 10 }]);
  await page.reload();
  await openCart(page);
  await expectCartItem(page, product.name, 10, product.cents);
  await expectTotal(page, product.cents * 10);
  await decrease.click();
  await expectCartItem(page, product.name, 9, product.cents);
  await expectTotal(page, product.cents * 9);
  await expect(increase).toBeEnabled();
  await closeCart(page);
  await setStoredCart(page, [{ productId: product.id, quantity: 1 }]);
  await openCart(page);
  await expectCartItem(page, product.name, 1, product.cents);
  await expect(decrease).toBeDisabled();
  await row.getByRole("button", { name: /^Удалить .* из корзины$/ }).click();
  await expect(
    cartDialog(page).getByText("Ваша корзина пока пуста.", { exact: true }),
  ).toBeVisible();
  await expect.poll(() => readStoredCart(page)).toEqual([]);
  await cartDialog(page)
    .getByRole("link", { name: "Перейти в каталог" })
    .click();
  await expect(page).toHaveURL(/\/catalog$/);
  await expect(cartDialog(page)).not.toBeVisible();
  await page.reload();
  await openCart(page);
  await expect(
    cartDialog(page).getByText("Ваша корзина пока пуста.", { exact: true }),
  ).toBeVisible();
});

test("3. Повторное добавление сверх 10 сохраняет лимит и показывает предупреждение", async ({
  page,
}) => {
  const product = await discoverProduct(page);
  await setStoredCart(page, [{ productId: product.id, quantity: 10 }]);
  await page.goto(product.href);
  await page
    .getByRole("region", { name: product.name, exact: true })
    .getByRole("button", { name: "Добавить в корзину", exact: true })
    .click();
  await expect(cartDialog(page).getByRole("alert")).toHaveText(
    "Максимум 10 шт. одного товара",
  );
  await expectCartItem(page, product.name, 10, product.cents);
  await expectTotal(page, product.cents * 10);
  await expect
    .poll(() => readStoredCart(page))
    .toEqual([{ productId: product.id, quantity: 10 }]);
});
