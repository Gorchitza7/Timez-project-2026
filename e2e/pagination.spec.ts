import { expect, test } from "@playwright/test";
import { catalogPageSnapshot, catalogSnapshot } from "./support/catalog";

// Только существующий ассортимент: подготовка сценария 8 начинается после этого проекта.
test("16. Пагинация: полный состав, переходы, история и сброс параметров", async ({
  page,
}) => {
  await page.goto("/catalog?sort=price_asc");
  const first = await catalogPageSnapshot(page);
  expect(
    first.total,
    "Для сквозной проверки нескольких страниц нужно более 12 существующих товаров; тест их не создаёт",
  ).toBeGreaterThan(12);
  const all = await catalogSnapshot(page);
  expect(all.map((p) => p.cents)).toEqual(
    all.map((p) => p.cents).sort((a, b) => a - b),
  );
  const pages = page.getByRole("navigation", { name: "Страницы каталога" });
  await expect(
    pages.getByRole("link", { name: "Страница 1", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(pages.getByText("Назад", { exact: true })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await pages.getByRole("link", { name: "Вперёд", exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("page") === "2" &&
      url.searchParams.get("sort") === "price_asc",
  );
  expect((await catalogPageSnapshot(page)).items).toEqual(all.slice(12, 24));
  await pages.getByRole("link", { name: "Назад", exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("page") &&
      url.searchParams.get("sort") === "price_asc",
  );
  expect((await catalogPageSnapshot(page)).items).toEqual(first.items);
  await page.goBack();
  await expect(page).toHaveURL((url) => url.searchParams.get("page") === "2");
  expect((await catalogPageSnapshot(page)).items).toEqual(all.slice(12, 24));
  await page
    .getByRole("navigation", { name: "Сортировка" })
    .getByRole("link", { name: "Сначала дороже" })
    .click();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("page") &&
      url.searchParams.get("sort") === "price_desc",
  );
  const descending = await catalogSnapshot(page);
  expect(descending.map((p) => p.cents)).toEqual(
    all.map((p) => p.cents).sort((a, b) => b - a),
  );
  expect(descending.map((p) => p.href).sort()).toEqual(
    all.map((p) => p.href).sort(),
  );
  await pages.getByRole("link", { name: "Вперёд", exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("page") === "2");
  const brand = page
    .getByRole("navigation", { name: "Бренды", exact: true })
    .getByRole("link")
    .filter({ hasText: /\([1-9]\d*\)$/ })
    .first();
  const href = await brand.getAttribute("href");
  if (!href)
    throw new Error("Нет непустого бренда для проверки сброса страницы");
  await brand.click();
  await expect(page).toHaveURL(new URL(href, page.url()).href);
  expect(new URL(page.url()).searchParams.has("page")).toBe(false);
  expect(new URL(page.url()).searchParams.get("sort")).toBe("price_desc");
  const filtered = await catalogPageSnapshot(page);
  if (filtered.total <= 12) await expect(pages).toHaveCount(0);
  else {
    await pages.getByRole("link", { name: "Вперёд", exact: true }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get("brand") ===
          new URL(href, page.url()).searchParams.get("brand") &&
        url.searchParams.get("sort") === "price_desc" &&
        url.searchParams.get("page") === "2",
    );
  }
});

test("16. Некорректная, последняя и пустая страницы", async ({ page }) => {
  await page.goto("/catalog");
  const { total } = await catalogPageSnapshot(page);
  const last = Math.max(1, Math.ceil(total / 12));
  await page.goto("/catalog?sort=price_desc&page=999999999");
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("page") === (last === 1 ? null : String(last)) &&
      url.searchParams.get("sort") === "price_desc",
  );
  const result = await catalogPageSnapshot(page);
  expect(result.total).toBe(total);
  if (last > 1)
    await expect(
      page
        .getByRole("navigation", { name: "Страницы каталога" })
        .getByText("Вперёд", { exact: true }),
    ).toHaveAttribute("aria-disabled", "true");
  for (const value of ["0", "-1", "1.5", "abc", "1"]) {
    await page.goto(`/catalog?sort=price_desc&page=${value}`);
    await expect(page).toHaveURL(
      (url) =>
        !url.searchParams.has("page") &&
        url.searchParams.get("sort") === "price_desc",
    );
    expect((await catalogPageSnapshot(page)).pageNumber).toBe(1);
  }
  await page.goto("/catalog?brand=missing-e2e-brand&page=100");
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("brand") === "missing-e2e-brand" &&
      !url.searchParams.has("page"),
  );
  expect((await catalogPageSnapshot(page)).total).toBe(0);
  await expect(
    page.getByRole("navigation", { name: "Страницы каталога" }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Товары каталога" })
      .getByText("Товары не найдены", { exact: true }),
  ).toBeVisible();
});
