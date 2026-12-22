"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useCart } from "@/components/cart/CartProvider";
import type { useCartCheck } from "@/components/cart/useCartCheck";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Checkbox } from "@/components/ui/Checkbox";
import { formatPrice } from "@/lib/format";
import {
  consentText,
  contactMethods,
  contactMethodLabels,
  orderFormSchema,
  orderResponseSchema,
  orderErrorMessage,
  type OrderDraft,
  type OrderRequest,
  type UnavailableOrderItem,
} from "@/lib/validation/order";

interface CheckoutFormProps {
  draft: OrderDraft;
  onChange: (draft: OrderDraft) => void;
  check: ReturnType<typeof useCartCheck>;
  onBack: () => void;
  onSuccess: (orderNumber: string) => void;
}
type FieldErrors = Partial<Record<keyof OrderDraft, string>>;
const warningClasses =
  "border border-danger/40 bg-danger/5 p-3 text-sm text-danger";

export function CheckoutForm({
  draft,
  onChange,
  check,
  onBack,
  onSuccess,
}: CheckoutFormProps) {
  const { items, getSnapshot, getOrderKey, subtractSubmitted } = useCart();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [warning, setWarning] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<UnavailableOrderItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const warningRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    backRef.current?.focus();
  }, []);
  useEffect(() => {
    if (warning || unavailable.length > 0) warningRef.current?.focus();
  }, [warning, unavailable]);
  useEffect(() => {
    // Focus after the error description and aria-invalid have reached the DOM.
    const first = Array.from(formRef.current?.elements ?? []).find(
      (element) =>
        element instanceof HTMLElement &&
        (element.getAttribute("name") ?? "") in errors,
    );
    if (first instanceof HTMLElement) first.focus();
  }, [errors]);

  function update<K extends keyof OrderDraft>(field: K, value: OrderDraft[K]) {
    onChange({ ...draft, [field]: value });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const parsed = orderFormSchema.safeParse(draft);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof OrderDraft;
        if (!next[field]) next[field] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setWarning(null);
    setUnavailable([]);
    inFlight.current = true;
    setSubmitting(true);
    try {
      const snapshot = await check.checkForSubmission();
      if (!snapshot || getSnapshot().revision !== snapshot.revision) {
        setWarning(
          "Состав корзины изменился. Проверьте обновлённый состав и отправьте заявку ещё раз.",
        );
        return;
      }
      const missing = snapshot.data.items.flatMap((item) =>
        item.status === "ok"
          ? []
          : [
              {
                productId: item.productId,
                name: item.product?.name ?? "Удалённый товар",
                reason: item.status,
              },
            ],
      );
      if (missing.length > 0) {
        setUnavailable(missing);
        return;
      }
      const idempotencyKey = getOrderKey();
      if (getSnapshot().revision !== snapshot.revision) {
        setWarning(
          "Состав корзины изменился. Проверьте обновлённый состав и отправьте заявку ещё раз.",
        );
        return;
      }
      const request: OrderRequest = {
        ...parsed.data,
        items: snapshot.items,
        idempotencyKey,
      };
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        cache: "no-store",
      });
      const body: unknown = await response.json();
      const result = orderResponseSchema.safeParse(body);
      if (!result.success) throw new Error("Invalid order response");
      if (response.ok && result.data.success) {
        subtractSubmitted(snapshot.items);
        onSuccess(result.data.data.orderNumber);
      } else if (
        response.status === 409 &&
        !result.data.success &&
        result.data.error.code === "UNAVAILABLE_ITEMS"
      ) {
        setUnavailable(result.data.error.items);
      } else {
        setWarning(orderErrorMessage);
      }
    } catch {
      setWarning(orderErrorMessage);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const blocked =
    !items.length ||
    check.loading ||
    check.error ||
    !check.data ||
    check.data.items.some((item) => item.status !== "ok");
  return (
    <div className="grid gap-6">
      <button
        ref={backRef}
        type="button"
        onClick={onBack}
        disabled={submitting}
        className="min-h-11 justify-self-start text-sm text-emerald underline-offset-4 enabled:hover:underline"
      >
        ← Корзина
      </button>
      <section
        aria-label="Состав заявки"
        className="grid gap-4 border-b border-noir/10 pb-5"
      >
        {check.loading ? <p role="status">Обновляем цены и наличие…</p> : null}
        {check.error ? (
          <div role="alert" className={warningClasses}>
            <p>Не удалось проверить корзину. Ваши товары сохранены.</p>
            <Button size="s" className="mt-3" onClick={check.retry}>
              Повторить
            </Button>
          </div>
        ) : null}
        {!items.length ? (
          <p role="status">Корзина пуста. Вернитесь к покупкам.</p>
        ) : null}
        {check.data ? (
          <>
            <ul className="grid gap-3">
              {check.data.items.map((item) => (
                <li
                  key={item.productId}
                  className="flex justify-between gap-4 text-sm"
                >
                  <span className="min-w-0 break-words">
                    {item.product?.name ?? "Удалённый товар"} × {item.quantity}
                  </span>
                  <span className="shrink-0">
                    {item.status === "ok"
                      ? formatPrice(item.lineTotal)
                      : "Недоступен"}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs uppercase tracking-label">Итого</span>
              <span className="font-serif text-total">
                {formatPrice(check.data.total)}
              </span>
            </div>
            {check.data.items.some((item) => item.status !== "ok") ? (
              <p role="alert" className={warningClasses}>
                Некоторые товары недоступны. Вернитесь в корзину и удалите их.
              </p>
            ) : null}
          </>
        ) : null}
      </section>
      {warning || unavailable.length ? (
        <div
          ref={warningRef}
          tabIndex={-1}
          role="alert"
          className={warningClasses}
        >
          {warning ? <p>{warning}</p> : null}
          {unavailable.length ? (
            <>
              <p>Не удалось оформить заявку: некоторые товары недоступны.</p>
              <ul className="my-3 list-inside list-disc">
                {unavailable.map((item) => (
                  <li key={item.productId}>
                    {item.name} —{" "}
                    {item.reason === "removed"
                      ? "товар удалён"
                      : "нет в наличии"}
                  </li>
                ))}
              </ul>
              <Button size="s" onClick={onBack}>
                Вернуться в корзину
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => void submit(event)}
        className="grid gap-5"
      >
        <p className="sr-only" role="status" aria-live="assertive">
          {Object.keys(errors).length
            ? "Проверьте поля формы. Исправьте отмеченные ошибки."
            : ""}
        </p>
        <fieldset disabled={submitting} className="grid min-w-0 gap-5">
          <legend className="sr-only">Контактные данные</legend>
          <Input
            className="disabled:text-noir/70"
            id="order-name"
            name="name"
            label="Имя"
            autoComplete="name"
            required
            value={draft.name}
            onChange={(e) => update("name", e.target.value)}
            error={errors.name}
          />
          <Input
            className="disabled:text-noir/70"
            id="order-phone"
            name="phone"
            label="Телефон"
            type="tel"
            autoComplete="tel"
            required
            value={draft.phone}
            onChange={(e) => update("phone", e.target.value)}
            error={errors.phone}
          />
          <Input
            className="disabled:text-noir/70"
            id="order-email"
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            required={draft.contactMethod === "EMAIL"}
            value={draft.email}
            onChange={(e) => update("email", e.target.value)}
            error={errors.email}
          />
          <div
            role="radiogroup"
            aria-labelledby="order-contact-label"
            aria-required="true"
            aria-invalid={Boolean(errors.contactMethod)}
            aria-describedby={
              errors.contactMethod ? "order-contact-error" : undefined
            }
          >
            <p
              id="order-contact-label"
              className="mb-3 text-eyebrow uppercase tracking-pill text-noir/70"
            >
              Способ связи <span aria-hidden="true">*</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {contactMethods.map((method) => (
                <label key={method} className="relative cursor-pointer">
                  <input
                    type="radio"
                    className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                    name="contactMethod"
                    value={method}
                    checked={draft.contactMethod === method}
                    onChange={() => update("contactMethod", method)}
                    aria-describedby={
                      errors.contactMethod ? "order-contact-error" : undefined
                    }
                  />
                  <span className="flex min-h-11 items-center rounded-full border border-noir/20 px-3 py-2 text-xs text-noir peer-checked:border-emerald peer-checked:bg-emerald peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold">
                    {contactMethodLabels[method]}
                  </span>
                </label>
              ))}
            </div>
            {errors.contactMethod ? (
              <p id="order-contact-error" className="mt-2 text-xs text-danger">
                {errors.contactMethod}
              </p>
            ) : null}
          </div>
          <Input
            className="disabled:text-noir/70"
            id="order-city"
            name="city"
            label="Город"
            autoComplete="address-level2"
            required
            value={draft.city}
            onChange={(e) => update("city", e.target.value)}
            error={errors.city}
          />
          <Textarea
            className="disabled:text-noir/70"
            id="order-comment"
            name="comment"
            label="Комментарий"
            rows={3}
            value={draft.comment}
            onChange={(e) => update("comment", e.target.value)}
            error={errors.comment}
          />
          <Checkbox
            id="order-consent"
            name="consent"
            label={consentText}
            required
            checked={draft.consent}
            onChange={(e) => update("consent", e.target.checked)}
            error={errors.consent}
          />
        </fieldset>
        <p className="sr-only" role="status">
          {submitting ? "Отправляем заявку…" : ""}
        </p>
        <Button
          className="disabled:text-noir/70"
          type="submit"
          disabled={blocked}
          loading={submitting}
          loadingLabel="Отправляем…"
        >
          Отправить заявку
        </Button>
      </form>
    </div>
  );
}
