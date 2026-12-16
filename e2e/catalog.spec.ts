import { expect, test, type Locator, type Page } from "@playwright/test";
import { catalogCards, priceInCents } from "./support/shop";

interface FilterOption {
  label: string;
  name: string;
  count: number;
  href: string;
}

async function options(nav: Locator) {
  const result: FilterOption[] = [];
  for (const link of await nav.getByRole("link").all()) {
    const label = ((await link.textContent()) ?? "").trim();
    const match = label.match(/^(.*) \((\d+)\)$/);
    const href = await link.getAttribute("href");
    if (match && href)
      result.push({ label, name: match[1], count: Number(match[2]), href });
  }
  return result;
}

async function snapshot(page: Page) {
  const status = page
    .getByRole("region", { name: "Фильтры и сортировка" })
    .getByRole("status");
  await expect(status).toHaveText(/^Показано: \d+$/);
  const count = Number(
    ((await status.textContent()) ?? "").replace(/^Показано:\s*/, ""),
  );
  await expect(catalogCards(page)).toHaveCount(count);
  const result: { href: string; cents: number }[] = [];
  for (const card of await catalogCards(page).all()) {
    const href = await card
      .getByRole("heading")
      .getByRole("link")
      .getAttribute("href");
    if (!href) throw new Error("Нет ссылки товара");
    result.push({
      href,
      cents: priceInCents(
        await card.getByRole("paragraph").filter({ hasText: /₴/ }).innerText(),
      ),
    });
  }
  return result;
}

async function choose(page: Page, nav: Locator, option: FilterOption) {
  await nav.getByRole("link", { name: option.label, exact: true }).click();
  await expect(page).toHaveURL(new URL(option.href, page.url()).href);
  await expect(
    nav.getByRole("link", { name: option.label, exact: true }),
  ).toHaveAttribute("aria-current", "true");
  await expect(catalogCards(page)).toHaveCount(option.count);
}

async function expectZeroPills(page: Page) {
  const region = page.getByRole("region", { name: "Фильтры и сортировка" });
  const pills = region.getByText(/^.+ \(0\)$/, { exact: true });
  const count = await pills.count();
  for (const pill of await pills.all()) {
    await expect(pill).toHaveAttribute("aria-disabled", "true");
    await expect(pill).not.toHaveAttribute("href");
    await expect(pill).not.toHaveAttribute("tabindex", "0");
  }
  await expect(region.getByRole("link", { name: /^.+ \(0\)$/ })).toHaveCount(0);
  return count;
}

test("2. Бренд, категория, сочетание и история браузера меняют выдачу и URL", async ({
  page,
}) => {
  await page.goto("/catalog");
  const initial = await snapshot(page);
  expect(
    initial.length,
    "Для проверки каталога нужен хотя бы один товар",
  ).toBeGreaterThan(0);
  const brands = page.getByRole("navigation", { name: "Бренды", exact: true });
  const categories = page.getByRole("navigation", {
    name: "Категории",
    exact: true,
  });
  const brandOptions = await options(brands);
  const brand =
    brandOptions.find(
      (item) => item.count > 0 && item.count < initial.length,
    ) ?? brandOptions.find((item) => item.count > 0);
  if (!brand) throw new Error("Для проверки фильтра нужен непустой бренд");
  await choose(page, brands, brand);
  const branded = await snapshot(page);
  for (const card of await catalogCards(page).all()) {
    await expect(card.getByText(brand.name, { exact: true })).toBeVisible();
  }
  if (brand.count < initial.length) expect(branded).not.toEqual(initial);
  let zeroCount = await expectZeroPills(page);
  const categoryOptions = await options(categories);
  const category =
    categoryOptions.find(
      (item) => item.count > 0 && item.count < branded.length,
    ) ?? categoryOptions.find((item) => item.count > 0);
  if (!category) throw new Error("У выбранного бренда нет непустой категории");
  await choose(page, categories, category);
  const combined = await snapshot(page);
  const combinedURL = page.url();
  const params = new URL(combinedURL).searchParams;
  expect(params.get("brand")).toBe(
    new URL(brand.href, page.url()).searchParams.get("brand"),
  );
  expect(params.get("category")).toBe(
    new URL(category.href, page.url()).searchParams.get("category"),
  );
  zeroCount += await expectZeroPills(page);
  await brands.getByRole("link", { name: "Все бренды", exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      !url.searchParams.has("brand") &&
      url.searchParams.get("category") === params.get("category"),
  );
  await expect(
    brands.getByRole("link", { name: "Все бренды", exact: true }),
  ).toHaveAttribute("aria-current", "true");
  const categorized = await snapshot(page);
  const categoryIds = new Set(categorized.map((item) => item.href));
  expect(combined).toEqual(
    branded.filter((item) => categoryIds.has(item.href)),
  );
  for (const item of categorized) expect(initial).toContainEqual(item);
  if (categorized.length < initial.length)
    expect(categorized).not.toEqual(initial);
  zeroCount += await expectZeroPills(page);
  await page.goBack();
  await expect(page).toHaveURL(combinedURL);
  await expect(
    categories.getByRole("link", { name: category.label, exact: true }),
  ).toHaveAttribute("aria-current", "true");
  await expect.poll(() => snapshot(page)).toEqual(combined);
  await page.goBack();
  await expect(page).toHaveURL(new URL(brand.href, page.url()).href);
  await expect(
    categories.getByRole("link", { name: "Все категории", exact: true }),
  ).toHaveAttribute("aria-current", "true");
  await expect.poll(() => snapshot(page)).toEqual(branded);
  if (zeroCount === 0)
    test.info().annotations.push({
      type: "data",
      description:
        "В проверенных состояниях нет нулевых пилюль; проверка применится при их появлении.",
    });
});

test("2. Сортировка по цене меняет порядок и URL; назад восстанавливает порядок", async ({
  page,
}) => {
  await page.goto("/catalog");
  const initial = await snapshot(page);
  expect(initial.length).toBeGreaterThan(0);
  const sorting = page.getByRole("navigation", { name: "Сортировка" });
  const ascending = sorting.getByRole("link", { name: "Сначала дешевле" });
  await ascending.click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("sort") === "price_asc",
  );
  await expect(ascending).toHaveAttribute("aria-current", "true");
  const cheap = await snapshot(page);
  expect(cheap.map((item) => item.cents)).toEqual(
    initial.map((item) => item.cents).sort((a, b) => a - b),
  );
  expect(cheap.map((item) => item.href).sort()).toEqual(
    initial.map((item) => item.href).sort(),
  );
  await sorting.getByRole("link", { name: "Сначала дороже" }).click();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("sort") === "price_desc",
  );
  await expect(
    sorting.getByRole("link", { name: "Сначала дороже" }),
  ).toHaveAttribute("aria-current", "true");
  const expensive = await snapshot(page);
  expect(expensive.map((item) => item.cents)).toEqual(
    initial.map((item) => item.cents).sort((a, b) => b - a),
  );
  expect(expensive.map((item) => item.href).sort()).toEqual(
    initial.map((item) => item.href).sort(),
  );
  if (new Set(initial.map((item) => item.cents)).size > 1)
    expect(expensive).not.toEqual(cheap);
  await page.goBack();
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("sort") === "price_asc",
  );
  await expect(ascending).toHaveAttribute("aria-current", "true");
  await expect.poll(() => snapshot(page)).toEqual(cheap);
});
