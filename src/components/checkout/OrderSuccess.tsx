"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";

export function OrderSuccess({
  orderNumber,
  onContinue,
}: {
  orderNumber: string;
  onContinue: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  return (
    <div className="flex h-full min-h-80 flex-col items-center justify-center gap-6 text-center">
      <div aria-hidden="true" className="h-px w-10 bg-gold" />
      <div role="status" aria-live="polite" className="grid gap-4">
        <h3 ref={titleRef} tabIndex={-1} className="font-serif text-3xl">
          Заявка №{orderNumber} принята
        </h3>
        <p className="text-sm text-noir/70">
          Менеджер свяжется с вами для подтверждения заказа.
        </p>
      </div>
      <Button onClick={onContinue}>Продолжить покупки</Button>
    </div>
  );
}
