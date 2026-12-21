import { expect, test } from "@playwright/test";
import { requireScenario8Ready } from "./support/database";
import { catalogCards } from "./support/shop";
import { catalogPageSnapshot } from "./support/catalog";

test("8. Реальная БД: нет в наличии, мягкое удаление и похожие товары", async ({
  page,
}) => {
  const fixture = await requireScenario8Ready();
  const [sold, deleted, available] = fixture.products;
  await page.goto(
    `/catalog?brand=${fixture.brand.slug}&category=${fixture.category.slug}`,
  );
  const snapshot = await catalogPageSnapshot(page);
  expect(snapshot.total).toBe(2);
  expect(snapshot.items.map((item) => item.href).sort()).toEqual(
    [`/product/${sold.slug}`, `/product/${available.slug}`].sort(),
  );
  const soldCard = catalogCards(page).filter({
    has: page.getByRole("heading", { name: sold.name, exact: true }),
  });
  await expect(soldCard).toHaveCount(1);
  await expect(
    soldCard.getByRole("button", { name: "Нет в наличии", exact: true }),
  ).toBeDisabled();
  await expect(
    page
      .getByRole("navigation", { name: "Бренды", exact: true })
      .getByRole("link", { name: `${fixture.brand.name} (2)`, exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Категории", exact: true })
      .getByRole("link", { name: `${fixture.category.name} (2)`, exact: true }),
  ).toBeVisible();
  await page.goto(`/product/${sold.slug}`);
  const details = page.getByRole("region", {
    name: `${fixture.brand.name} ${sold.name}`,
    exact: true,
  });
  await expect(
    details.getByRole("button", { name: "Нет в наличии", exact: true }),
  ).toBeDisabled();
  const similar = page.getByRole("region", {
    name: "Похожие товары",
    exact: true,
  });
  await expect(similar.getByRole("article")).toHaveCount(1);
  await expect(
    similar
      .getByRole("heading", { name: available.name, exact: true })
      .getByRole("link"),
  ).toHaveAttribute("href", `/product/${available.slug}`);
  await expect(
    similar.locator(`a[href="/product/${deleted.slug}"]`),
  ).toHaveCount(0);
  await page.goto(`/product/${available.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `${fixture.brand.name} ${available.name}`,
  );
  await expect(similar).toHaveCount(0);
  await page.goto(`/product/${deleted.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Страница не найдена",
  );
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await page.goto("/brands");
  await expect(
    page
      .getByRole("main")
      .getByRole("link", { name: new RegExp(fixture.brand.name) }),
  ).toHaveCount(0);
});
