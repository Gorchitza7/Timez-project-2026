import { expect, type Page } from "@playwright/test";
import { catalogCards, priceInCents } from "./shop";

export async function catalogPageSnapshot(page: Page, expectedBrand?: string) {
  const status = page
    .getByRole("region", { name: "Фильтры и сортировка" })
    .getByRole("status");
  await expect(status).toHaveText(/^Показано: \d+ из \d+$/);
  const match = (await status.textContent())?.match(
    /^Показано: (\d+) из (\d+)$/,
  );
  if (!match) throw new Error("Нет счётчика каталога");
  const shown = Number(match[1]);
  const total = Number(match[2]);
  const pageNumber = Number(new URL(page.url()).searchParams.get("page") ?? 1);
  expect(shown).toBe(Math.min(12, Math.max(0, total - (pageNumber - 1) * 12)));
  await expect(catalogCards(page)).toHaveCount(shown);
  const items: { href: string; cents: number }[] = [];
  for (const card of await catalogCards(page).all()) {
    const href = await card
      .getByRole("heading")
      .getByRole("link")
      .getAttribute("href");
    if (!href) throw new Error("Нет ссылки товара");
    if (expectedBrand)
      await expect(
        card.getByText(expectedBrand, { exact: true }),
      ).toBeVisible();
    items.push({
      href,
      cents: priceInCents(
        await card.getByRole("paragraph").filter({ hasText: /₴/ }).innerText(),
      ),
    });
  }
  return { items, total, pageNumber };
}

/** Дополнительная вкладка сохраняет историю и выбранную страницу основного сценария. */
export async function catalogSnapshot(page: Page, expectedBrand?: string) {
  const first = await catalogPageSnapshot(page, expectedBrand);
  expect(first.pageNumber).toBe(1);
  const items = [...first.items];
  if (first.total > 12) {
    const reader = await page.context().newPage();
    try {
      for (let number = 2; number <= Math.ceil(first.total / 12); number++) {
        const url = new URL(page.url());
        url.searchParams.set("page", String(number));
        await reader.goto(url.href);
        const next = await catalogPageSnapshot(reader, expectedBrand);
        expect(next.total).toBe(first.total);
        expect(next.pageNumber).toBe(number);
        items.push(...next.items);
      }
    } finally {
      await reader.close();
    }
  }
  expect(items).toHaveLength(first.total);
  expect(new Set(items.map((item) => item.href)).size).toBe(first.total);
  return items;
}
