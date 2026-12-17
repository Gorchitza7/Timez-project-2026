import { expect, type Locator, type Page } from "@playwright/test";
import { cartItemsSchema, type CartItem } from "../../src/lib/validation/cart";

export const storageKey = "timez-cart";
export const cartEndpoint = "**/api/cart/check";

export function catalogCards(page: Page) {
  return page
    .getByRole("region", { name: "Товары каталога" })
    .getByRole("article");
}

export function availableCards(page: Page) {
  return catalogCards(page).filter({
    has: page.getByRole("button", { name: "Добавить в корзину", exact: true }),
  });
}

/** Parse displayed currency independently of the application's formatter. */
export function priceInCents(text: string) {
  const match = text.match(/([\d\s\u00a0\u202f]+(?:,\d{1,2})?)\s*₴/);
  if (!match) throw new Error(`Не найдена цена: ${text}`);
  const value = Number(match[1].replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(value)) throw new Error(`Некорректная цена: ${text}`);
  return Math.round(value * 100);
}

export function moneyPattern(cents: number) {
  const formatted = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 2,
  }).format(cents / 100);
  return new RegExp(
    `${formatted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s/g, "\\s*")}\\s*₴`,
  );
}

export async function readCard(card: Locator) {
  await expect(card).toBeVisible();
  const link = card.getByRole("link").first();
  const name = await link.getAttribute("aria-label");
  const href = await link.getAttribute("href");
  if (!name || !href) throw new Error("У карточки нет названия или ссылки");
  const price = card.getByRole("paragraph").filter({ hasText: /₴/ });
  await expect(price).toHaveCount(1);
  return { name, href, cents: priceInCents(await price.innerText()) };
}

export function cartDialog(page: Page) {
  return page.getByRole("dialog", { name: "Корзина", exact: true });
}

export function cartRows(page: Page) {
  return cartDialog(page)
    .getByRole("list", { name: "Товары в корзине" })
    .getByRole("listitem");
}

export async function openCart(page: Page) {
  await page.getByRole("button", { name: /^Корзина(?:: \d+ шт\.)?$/ }).click();
  await expect(cartDialog(page)).toBeVisible();
}

export async function closeCart(page: Page) {
  await cartDialog(page)
    .getByRole("button", { name: "Закрыть корзину" })
    .click();
  await expect(cartDialog(page)).not.toBeVisible();
}

export async function readStoredCart(page: Page) {
  const raw = await page.evaluate(
    (key) => localStorage.getItem(key),
    storageKey,
  );
  const parsed: unknown = JSON.parse(raw ?? "[]");
  return cartItemsSchema.parse(parsed);
}

export async function setStoredCart(page: Page, items: CartItem[]) {
  await page.evaluate(
    ({ key, items }) => {
      localStorage.setItem(key, JSON.stringify(items));
    },
    { key: storageKey, items },
  );
  await page.reload();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  await expect(page.getByRole("banner").getByRole("status")).toHaveText(
    `В корзине ${count} шт.`,
  );
}

export async function expectTotal(page: Page, cents: number) {
  const dialog = cartDialog(page);
  await expect(
    dialog.getByRole("status").filter({ hasText: "Обновляем цены" }),
  ).toHaveCount(0);
  // Check the total itself, independently of the controls following it.
  await expect(
    dialog.getByLabel("Итого в корзине", { exact: true }),
  ).toHaveText(new RegExp(`^Итого\\s*${moneyPattern(cents).source}\\s*$`));
}

export async function expectCartItem(
  page: Page,
  name: string,
  quantity: number,
  cents: number,
) {
  const item = cartRows(page).filter({
    has: page.getByRole("link", { name, exact: true }),
  });
  await expect(item).toHaveCount(1);
  await expect(item.getByRole("group", { name: /^Количество:/ })).toHaveText(
    new RegExp(`^−\\s*${quantity}\\s*\\+$`),
  );
  await expect(
    item.getByRole("paragraph").filter({ hasText: /\/ шт\./ }),
  ).toHaveText(new RegExp(`^${moneyPattern(cents).source} / шт\\.$`));
  await expect(
    item.getByRole("paragraph").filter({
      hasText: new RegExp(`^${moneyPattern(cents * quantity).source}$`),
    }),
  ).toBeVisible();
}

/** Discover identity and price through the UI; never read the catalogue fixture. */
export async function discoverProduct(page: Page) {
  await page.goto("/catalog");
  const card = availableCards(page).first();
  const product = await readCard(card);
  await card
    .getByRole("button", { name: "Добавить в корзину", exact: true })
    .click();
  await expectTotal(page, product.cents);
  await expect.poll(async () => (await readStoredCart(page)).length).toBe(1);
  const [item] = await readStoredCart(page);
  const name = await cartRows(page).getByRole("link").innerText();
  await closeCart(page);
  await page.goto("/");
  return { ...product, name, id: item.productId };
}
