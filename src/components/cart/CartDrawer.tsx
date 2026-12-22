"use client";

import { useRef, useState } from "react";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { OrderSuccess } from "@/components/checkout/OrderSuccess";
import { emptyOrderDraft } from "@/lib/validation/order";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { formatPrice } from "@/lib/format";
import { CartItemRow } from "./CartItemRow";
import { useCart } from "./CartProvider";
import { useCartCheck } from "./useCartCheck";

export function CartDrawer() {
  const {
    items,
    open,
    ready,
    closeCart,
    message,
    openerRef,
    cartButtonRef,
    getOrderKey,
  } = useCart();
  const check = useCartCheck();
  const { data, error, loading, retry } = check;
  const [step, setStep] = useState<"cart" | "checkout" | "success">("cart");
  const [draft, setDraft] = useState(emptyOrderDraft);
  const [orderNumber, setOrderNumber] = useState("");
  const checkoutRef = useRef<HTMLButtonElement>(null);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const unavailable = data?.items.some((item) => item.status !== "ok");
  return (
    <Drawer
      open={open}
      onClose={closeCart}
      title={
        step === "checkout"
          ? "Оформление заявки"
          : step === "success"
            ? "Заявка принята"
            : "Корзина"
      }
      closeLabel="Закрыть корзину"
      returnFocusRef={openerRef}
      fallbackFocusRef={cartButtonRef}
      footer={
        step === "cart" ? (
          <div className="grid gap-5">
            {items.length > 0 && data ? (
              <div
                aria-label="Итого в корзине"
                className="flex items-center justify-between gap-4"
              >
                <span className="text-xs uppercase tracking-label">Итого</span>
                <span className="font-serif text-total">
                  {formatPrice(data.total)}
                </span>
              </div>
            ) : null}
            <Button
              className="disabled:text-noir/70"
              ref={checkoutRef}
              disabled={
                !ready ||
                !items.length ||
                !data ||
                loading ||
                error ||
                unavailable
              }
              onClick={() => {
                getOrderKey();
                setStep("checkout");
              }}
              arrow
            >
              Оформить заявку
            </Button>
          </div>
        ) : undefined
      }
    >
      {step === "success" ? (
        <OrderSuccess
          orderNumber={orderNumber}
          onContinue={() => {
            closeCart();
            setStep("cart");
          }}
        />
      ) : step === "checkout" ? (
        <CheckoutForm
          draft={draft}
          onChange={setDraft}
          check={check}
          onBack={() => {
            setStep("cart");
            requestAnimationFrame(() => {
              const button = checkoutRef.current;
              if (button?.disabled)
                button
                  .closest("dialog")
                  ?.querySelector<HTMLElement>("h2")
                  ?.focus();
              else button?.focus();
            });
          }}
          onSuccess={(number) => {
            setOrderNumber(number);
            setDraft(emptyOrderDraft);
            setStep("success");
          }}
        />
      ) : (
        <>
          <p
            className="sr-only"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {ready && open ? `В корзине ${count} шт.` : ""}
          </p>
          {message ? (
            <p
              key={message.id}
              role="alert"
              className="mb-4 border border-danger/40 bg-danger/5 p-3 text-sm text-danger"
            >
              {message.text}
            </p>
          ) : null}
          {!ready ? (
            <p role="status">Загрузка корзины…</p>
          ) : items.length === 0 ? (
            <div className="flex h-full min-h-64 flex-col items-center justify-center gap-6 text-center">
              <p className="text-base">Ваша корзина пока пуста.</p>
              <Button
                href="/catalog"
                onClick={closeCart}
                className="max-w-70"
                arrow
              >
                Перейти в каталог
              </Button>
            </div>
          ) : (
            <>
              {unavailable ? (
                <p
                  role="alert"
                  className="mb-4 border border-danger/40 bg-danger/5 p-3 text-sm text-danger"
                >
                  Некоторые товары недоступны и не входят в итоговую сумму.
                  Удалите их из корзины.
                </p>
              ) : null}
              {error ? (
                <div
                  role="alert"
                  className="mb-4 border border-danger/40 bg-danger/5 p-3 text-sm text-danger"
                >
                  <p className="mb-3">
                    Не удалось проверить корзину. Ваши товары сохранены.
                    Попробуйте ещё раз.
                  </p>
                  <Button onClick={retry} size="s">
                    Повторить
                  </Button>
                </div>
              ) : null}
              {loading ? (
                <p role="status" className="text-xs text-emerald">
                  Обновляем цены и наличие…
                </p>
              ) : null}
              <ul aria-label="Товары в корзине">
                {items.map((item, index) => (
                  <CartItemRow
                    key={item.productId}
                    item={item}
                    checked={data?.items[index]}
                    loading={loading}
                    index={index}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Drawer>
  );
}
