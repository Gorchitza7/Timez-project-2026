import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { catalogCards } from "./support/shop";

test("4. Несуществующий товар: 404 с общей шапкой и подвалом", async ({
  page,
}) => {
  await page.goto(`/product/e2e-missing-${randomUUID()}`);
  await expect(
    page.getByRole("heading", { name: "Страница не найдена" }),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByText("404", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "TIMEZ — главная" }),
  ).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "В каталог", exact: true })
    .click();
  await expect(page).toHaveURL(/\/catalog$/);
  await expect(catalogCards(page).first()).toBeVisible();
});
