import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ProductCard } from "@/components/catalog/ProductCard";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { CartProvider } from "@/components/cart/CartProvider";

const base = {
  href: "/product/fixture",
  brand: "Casio",
  name: "Test-123",
  price: 12000,
};
it.each([
  ["IN_STOCK", "В наличии"],
  ["ON_ORDER", "Под заказ"],
  ["OUT_OF_STOCK", "Нет в наличии"],
] as const)(
  "показывает текст статуса %s и доступную ссылку",
  (availability, label) => {
    render(<ProductCard {...base} availability={availability} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Casio Test-123" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Casio Test-123" }),
    ).toHaveAttribute("href", "/product/fixture");
    expect(
      screen.getByRole("heading", { name: "Test‑123" }),
    ).toBeInTheDocument();
    expect(screen.getByText("12 000 ₴")).toBeInTheDocument();
  },
);
it("показывает строку переданных характеристик", () => {
  render(
    <ProductCard
      {...base}
      availability="IN_STOCK"
      characteristics={[
        { name: "Тип", value: "Тестовый тип" },
        { name: "Материал", value: "Тестовый материал" },
      ]}
    />,
  );
  expect(
    screen.getByText("Тестовый тип · Тестовый материал"),
  ).toBeInTheDocument();
});
it("без характеристик не придумывает значения", () => {
  render(<ProductCard {...base} availability="IN_STOCK" />);
  expect(screen.queryByText(/·/)).not.toBeInTheDocument();
});
it("карточка недоступного товара содержит отключённое действие", () => {
  render(
    <CartProvider>
      <ProductCard
        {...base}
        availability="OUT_OF_STOCK"
        action={<AddToCartButton productId="a" availability="OUT_OF_STOCK" />}
      />
    </CartProvider>,
  );
  expect(screen.getByRole("button", { name: "Нет в наличии" })).toBeDisabled();
});
