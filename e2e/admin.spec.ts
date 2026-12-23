import { test, expect } from "./support/admin-test";
import { ADMIN_SESSION_COOKIE } from "../src/lib/constants";

for (const width of [375, 1440]) {
  test(`7. Вход и выход администратора (${width}px)`, async ({
    page,
    context,
    admin,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto("/manage-store/orders");
    await expect(page).toHaveURL(/\/manage-store$/);
    expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, nofollow",
    );
    await page.getByLabel("Логин").fill(admin.login);
    await page.getByLabel("Пароль").fill("wrong-synthetic-password");
    await page.getByRole("button", { name: "Войти", exact: true }).click();
    const loginForm = page
      .locator("form")
      .filter({ has: page.getByLabel("Логин") });
    await expect(loginForm.getByRole("alert")).toHaveText(
      "Неверный логин или пароль",
    );
    await expect(page).toHaveURL(/\/manage-store$/);
    // React сбрасывает uncontrolled-поля после результата Action.
    await page.getByLabel("Логин").fill(admin.login);
    await page.getByLabel("Пароль").fill(admin.password);
    await page.getByRole("button", { name: "Войти", exact: true }).click();
    await expect(page).toHaveURL(/\/manage-store\/orders$/);
    await expect(
      page.getByRole("heading", { name: "Заявки", exact: true }),
    ).toBeVisible();
    const cookie = (await context.cookies()).find(
      (item) => item.name === ADMIN_SESSION_COOKIE,
    );
    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
    });
    expect(await page.evaluate(() => document.cookie)).not.toContain(
      ADMIN_SESSION_COOKIE,
    );
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Заявки", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Выйти", exact: true }).click();
    await expect(page).toHaveURL(/\/manage-store$/);
    expect(
      (await context.cookies()).some(
        (item) => item.name === ADMIN_SESSION_COOKIE,
      ),
    ).toBe(false);
    await page.goto("/manage-store/orders");
    await expect(page).toHaveURL(/\/manage-store$/);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}
