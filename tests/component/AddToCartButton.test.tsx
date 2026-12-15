import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { CartProvider } from "@/components/cart/CartProvider";
import { CartButton } from "@/components/cart/CartButton";

beforeEach(() => vi.useFakeTimers());
it("Нет в наличии остаётся неактивной после загрузки корзины", async () => {
  render(
    <CartProvider>
      <CartButton />
      <AddToCartButton productId="a" availability="OUT_OF_STOCK" />
    </CartProvider>,
  );
  await act(() => vi.advanceTimersByTimeAsync(20));
  const button = screen.getByRole("button", { name: "Нет в наличии" });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(screen.getByRole("button", { name: "Корзина" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  expect(JSON.parse(localStorage.getItem("timez-cart")!)).toEqual([]);
});
it.each(["IN_STOCK", "ON_ORDER"] as const)(
  "добавляет доступный товар %s после готовности корзины",
  async (availability) => {
    render(
      <CartProvider>
        <CartButton />
        <AddToCartButton
          productId="a"
          availability={availability}
          quantity={2}
        />
      </CartProvider>,
    );
    const button = screen.getByRole("button", { name: "Добавить в корзину" });
    expect(button).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(20));
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(
      screen.getByRole("button", { name: "Корзина: 2 шт." }),
    ).toHaveAttribute("aria-expanded", "true");
  },
);
