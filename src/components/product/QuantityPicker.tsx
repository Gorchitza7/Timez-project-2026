"use client";

import { CART_MAX_QUANTITY, CART_MIN_QUANTITY } from "@/lib/constants";

interface QuantityPickerProps {
  quantity: number;
  onChange: (quantity: number) => void;
  disabled?: boolean;
}

export function QuantityPicker({
  quantity,
  onChange,
  disabled = false,
}: QuantityPickerProps) {
  const buttonClass =
    "flex size-10 items-center justify-center text-noir transition-colors duration-300 enabled:not-aria-disabled:hover:bg-surface disabled:text-noir/60";
  return (
    <div
      className="inline-flex items-center border border-noir/20"
      role="group"
      aria-label="Количество товара"
    >
      <button
        type="button"
        aria-label="Уменьшить количество товара"
        className={buttonClass}
        disabled={disabled || quantity <= CART_MIN_QUANTITY}
        onClick={() => onChange(Math.max(CART_MIN_QUANTITY, quantity - 1))}
      >
        −
      </button>
      <output className="min-w-10 text-center text-sm" aria-live="polite">
        {quantity}
      </output>
      <button
        type="button"
        aria-label="Увеличить количество товара"
        className={buttonClass}
        disabled={disabled || quantity >= CART_MAX_QUANTITY}
        onClick={() => onChange(Math.min(CART_MAX_QUANTITY, quantity + 1))}
      >
        +
      </button>
    </div>
  );
}
