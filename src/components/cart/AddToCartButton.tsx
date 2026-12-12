"use client";

import { Button } from "@/components/ui/Button";
import type { Availability } from "@/lib/constants";
import { useCart } from "./CartProvider";

export interface AddToCartButtonProps {
  productId: string;
  availability: Availability;
  quantity?: number;
}

export function AddToCartButton({
  productId,
  availability,
  quantity = 1,
}: AddToCartButtonProps) {
  const { addItem, ready } = useCart();
  const unavailable = availability === "OUT_OF_STOCK";
  return (
    <Button
      disabled={!ready || unavailable}
      className="disabled:text-noir/70"
      arrow={!unavailable}
      onClick={(event) => addItem(productId, quantity, event.currentTarget)}
    >
      {unavailable ? "Нет в наличии" : "Добавить в корзину"}
    </Button>
  );
}
