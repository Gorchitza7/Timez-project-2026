"use client";

import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { CART_MAX_QUANTITY, CART_MIN_QUANTITY } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import type { CartItem, CheckedCartItem } from "@/lib/validation/cart";
import { useCart } from "./CartProvider";

interface CartItemRowProps {
  item: CartItem;
  checked?: CheckedCartItem;
  loading: boolean;
  index: number;
}

export function CartItemRow({
  item,
  checked,
  loading,
  index,
}: CartItemRowProps) {
  const { changeQuantity, removeItem, closeCart } = useCart();
  const product = checked?.product;
  const unavailable = checked && checked.status !== "ok";
  const label =
    product?.name ??
    (checked?.status === "removed"
      ? `Удалённый товар ${index + 1}`
      : `Товар ${index + 1}`);
  const quantityClass =
    "flex size-7 items-center justify-center text-sm text-noir transition-colors duration-300 enabled:not-aria-disabled:hover:bg-surface disabled:text-noir/60";
  return (
    <li
      className={`border-b py-5 ${unavailable ? "border-danger/40 bg-danger/5" : "border-noir/10"}`}
    >
      <div className="flex items-start gap-4">
        <div className="relative h-24 w-20 shrink-0 border border-noir/10 bg-surface p-2">
          {product ? (
            <Image
              src={product.imageSrc ?? "/placeholder-product.svg"}
              alt={product.name}
              width={64}
              height={80}
              className="h-full w-full object-contain"
            />
          ) : (
            <div
              aria-hidden="true"
              className={`h-full bg-fog ${loading ? "animate-pulse motion-reduce:animate-none" : ""}`}
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {loading ? (
                <div
                  aria-hidden="true"
                  className="mb-2 h-6 w-full animate-pulse bg-fog motion-reduce:animate-none"
                />
              ) : (
                <h3 className="font-serif text-lg leading-snug wrap-break-word">
                  {product ? (
                    <Link
                      href={`/product/${product.slug}`}
                      onClick={closeCart}
                      className="hover:text-emerald"
                    >
                      {product.name}
                    </Link>
                  ) : (
                    label
                  )}
                </h3>
              )}
            </div>
            <button
              type="button"
              aria-label={`Удалить ${label} из корзины`}
              onClick={() => removeItem(item.productId)}
              className="flex size-7 shrink-0 items-center justify-center text-danger transition-colors duration-300 enabled:not-aria-disabled:hover:bg-danger/10 enabled:not-aria-disabled:hover:text-noir"
            >
              ×
            </button>
          </div>
          {checked?.status === "removed" ? (
            <p className="mt-2 text-xs text-danger">Товар больше недоступен</p>
          ) : null}
          {checked?.status === "out_of_stock" ? (
            <p className="mt-2 text-xs text-danger">Нет в наличии</p>
          ) : null}
          {product?.availability === "ON_ORDER" ? (
            <div className="mt-2">
              <Badge variant="on_order">Под заказ</Badge>
            </div>
          ) : null}
          {loading ? (
            <div
              aria-hidden="true"
              className="mt-2 h-4 w-24 animate-pulse bg-fog motion-reduce:animate-none"
            />
          ) : product ? (
            <p className="mt-2 text-xs text-noir/70">
              {formatPrice(product.price)} / шт.
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex items-center border border-noir/20"
              role="group"
              aria-label={`Количество: ${label}`}
            >
              <button
                type="button"
                className={quantityClass}
                aria-label={`Уменьшить количество: ${label}`}
                disabled={item.quantity <= CART_MIN_QUANTITY}
                onClick={() => changeQuantity(item.productId, -1)}
              >
                −
              </button>
              <span className="min-w-7 text-center text-sm">
                {item.quantity}
              </span>
              <button
                type="button"
                className={quantityClass}
                aria-label={`Увеличить количество: ${label}`}
                disabled={item.quantity >= CART_MAX_QUANTITY}
                onClick={() => changeQuantity(item.productId, 1)}
              >
                +
              </button>
            </div>
            {checked?.status === "ok" ? (
              <p className="text-sm font-medium">
                {formatPrice(checked.lineTotal)}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}
