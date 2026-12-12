"use client";

import { useCart } from "./CartProvider";

export function CartButton() {
  const { items, ready, open, openCart, cartButtonRef } = useCart();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <>
      <button
        ref={cartButtonRef}
        type="button"
        aria-label={ready && count > 0 ? `Корзина: ${count} шт.` : "Корзина"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => openCart(event.currentTarget)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 text-white transition-colors duration-300 enabled:not-aria-disabled:hover:text-gold-light"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          className="size-5 shrink-0"
        >
          <path d="M5 8h14v13H5zM8 8V6a4 4 0 0 1 8 0v2" />
        </svg>
        {ready && count > 0 ? (
          <span className="text-xs font-semibold text-gold-light">{count}</span>
        ) : null}
      </button>
      <span
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {ready ? `В корзине ${count} шт.` : ""}
      </span>
    </>
  );
}
