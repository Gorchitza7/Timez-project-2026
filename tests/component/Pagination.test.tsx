import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { Pagination } from "@/components/catalog/Pagination";
import { SortLinks } from "@/components/catalog/SortLinks";
import { CatalogFilters } from "@/components/catalog/CatalogFilters";

it.each([0, 1, 12])("переключатель отсутствует при %i товарах", (total) => {
  render(<Pagination page={1} total={total} query="" />);
  expect(
    screen.queryByRole("navigation", { name: "Страницы каталога" }),
  ).not.toBeInTheDocument();
});
it("при 13 товарах показывает две страницы, активную и отключённое Назад", async () => {
  render(
    <Pagination page={1} total={13} query="brand=casio&sort=price_desc" />,
  );
  expect(screen.getByRole("link", { name: "Страница 1" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const second = screen.getByRole("link", { name: "Страница 2" });
  expect(second).toHaveAttribute(
    "href",
    "/catalog?brand=casio&sort=price_desc&page=2",
  );
  expect(screen.getByText("Назад")).toHaveAttribute("aria-disabled", "true");
  expect(screen.queryByRole("link", { name: "Назад" })).not.toBeInTheDocument();
  const user = userEvent.setup();
  await user.tab();
  expect(screen.getByRole("link", { name: "Страница 1" })).toHaveFocus();
  await user.tab();
  expect(second).toHaveFocus();
});
it("последняя страница отключает Вперёд и возвращает на первую без page", () => {
  render(<Pagination page={2} total={24} query="category=sport&page=2" />);
  expect(screen.getByRole("link", { name: "Назад" })).toHaveAttribute(
    "href",
    "/catalog?category=sport",
  );
  expect(screen.getByText("Вперёд")).toHaveAttribute("aria-disabled", "true");
  expect(
    screen.queryByRole("link", { name: "Вперёд" }),
  ).not.toBeInTheDocument();
});
it("смена сортировки и фильтра сбрасывает страницу, сохраняя остальные параметры", () => {
  const query = "brand=casio&category=sport&sort=price_desc&page=2";
  render(
    <>
      <SortLinks value="price_desc" query={query} />
      <CatalogFilters
        brands={[{ name: "Timex", slug: "timex", count: 1 }]}
        categories={[]}
        brand="casio"
        category="sport"
        query={query}
      />
    </>,
  );
  expect(screen.getByRole("link", { name: "Сначала дешевле" })).toHaveAttribute(
    "href",
    "/catalog?brand=casio&category=sport&sort=price_asc",
  );
  expect(screen.getByRole("link", { name: "Timex (1)" })).toHaveAttribute(
    "href",
    "/catalog?brand=timex&category=sport&sort=price_desc",
  );
});
