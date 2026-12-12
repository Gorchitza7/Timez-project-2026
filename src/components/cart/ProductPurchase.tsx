"use client";

import { useState } from "react";
import { QuantityPicker } from "@/components/product/QuantityPicker";
import { AddToCartButton, type AddToCartButtonProps } from "./AddToCartButton";

export function ProductPurchase(props: Omit<AddToCartButtonProps, "quantity">) {
  const [quantity, setQuantity] = useState(1);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <QuantityPicker
        quantity={quantity}
        onChange={setQuantity}
        disabled={props.availability === "OUT_OF_STOCK"}
      />
      <div className="min-w-0 grow">
        <AddToCartButton {...props} quantity={quantity} />
      </div>
    </div>
  );
}
