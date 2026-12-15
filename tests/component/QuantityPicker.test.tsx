import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { QuantityPicker } from "@/components/product/QuantityPicker";

function Picker({
  initial = 1,
  disabled = false,
}: {
  initial?: number;
  disabled?: boolean;
}) {
  const [quantity, setQuantity] = useState(initial);
  return (
    <QuantityPicker
      quantity={quantity}
      onChange={setQuantity}
      disabled={disabled}
    />
  );
}
it("изменяет количество в пределах 1–10, блокируя крайние кнопки", async () => {
  const user = userEvent.setup();
  render(<Picker />);
  const minus = screen.getByRole("button", {
    name: "Уменьшить количество товара",
  });
  const plus = screen.getByRole("button", {
    name: "Увеличить количество товара",
  });
  expect(minus).toBeDisabled();
  await user.click(minus);
  expect(screen.getByRole("status")).toHaveTextContent("1");
  for (let i = 0; i < 9; i++) await user.click(plus);
  expect(screen.getByRole("status")).toHaveTextContent("10");
  expect(plus).toBeDisabled();
  await user.click(plus);
  expect(screen.getByRole("status")).toHaveTextContent("10");
  await user.click(minus);
  expect(screen.getByRole("status")).toHaveTextContent("9");
  expect(plus).toBeEnabled();
});
it("отключённый выбор количества не меняет значение", async () => {
  const user = userEvent.setup();
  render(<Picker initial={5} disabled />);
  for (const button of screen.getAllByRole("button")) {
    expect(button).toBeDisabled();
    await user.click(button);
  }
  expect(screen.getByRole("status")).toHaveTextContent("5");
});
