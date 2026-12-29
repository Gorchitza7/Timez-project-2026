"use client";
import { useState, useTransition } from "react";
import { Select } from "@/components/ui/Select";
import { Toast } from "@/components/ui/Toast";
import { OrderStatusBadge } from "./OrderStatusBadge";
import {
  orderStatusOptions,
  type OrderStatus,
  type OrderStatusResult,
} from "@/lib/validation/admin-order";
export function OrderStatusSelect({
  id,
  status,
  changeAction,
}: {
  id: number;
  status: OrderStatus;
  changeAction: (input: unknown) => Promise<OrderStatusResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [toast, setToast] = useState(false);
  return (
    <div className="mt-6 grid gap-4">
      <div>
        <OrderStatusBadge status={status} />
      </div>
      <Select
        id="order-status"
        label="Статус заявки"
        value={status}
        options={orderStatusOptions}
        disabled={pending}
        error={error}
        onChange={(event) => {
          const value = event.target.value;
          setError("");
          startTransition(async () => {
            try {
              const result = await changeAction({ id, status: value });
              if (!result.success) setError(result.error.message);
              else setToast(true);
            } catch {
              setError(
                "Не удалось изменить статус. Обновите страницу и повторите попытку.",
              );
            }
          });
        }}
      />
      {pending ? (
        <p role="status" className="text-sm">
          Сохраняем статус…
        </p>
      ) : null}
      <Toast
        open={toast}
        message="Статус обновлён."
        onClose={() => setToast(false)}
      />
    </div>
  );
}
