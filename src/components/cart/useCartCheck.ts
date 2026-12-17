"use client";

import { useEffect, useRef, useState } from "react";
import { CART_CHECK_DELAY_MS } from "@/lib/constants";
import {
  cartCheckResponseSchema,
  type CartCheckData,
  type CartItem,
} from "@/lib/validation/cart";
import { useCart } from "./CartProvider";

type CheckResult =
  | { key: string; status: "success"; data: CartCheckData }
  | { key: string; status: "error" };

async function fetchCartCheck(items: CartItem[], signal?: AbortSignal) {
  const response = await fetch("/api/cart/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(items),
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Cart check failed");
  const body: unknown = await response.json();
  const { data } = cartCheckResponseSchema.parse(body);
  if (
    data.items.length !== items.length ||
    data.items.some(
      (item, index) =>
        item.productId !== items[index].productId ||
        item.quantity !== items[index].quantity ||
        (item.product !== null && item.product.id !== item.productId),
    )
  ) {
    throw new Error("Cart response does not match request");
  }
  return data;
}

export function useCartCheck() {
  const {
    items,
    revision,
    ready,
    open,
    opening,
    isCurrentRevision,
    getSnapshot,
  } = useCart();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<CheckResult | null>(null);
  const previous = useRef({ opening: -1, retry: -1 });
  const latestRequest = useRef(0);
  const key = `${opening}:${revision}:${retry}`;

  useEffect(() => {
    if (!open || !ready || items.length === 0) return;
    const immediate =
      previous.current.opening !== opening || previous.current.retry !== retry;
    previous.current = { opening, retry };
    const requestId = ++latestRequest.current;
    const controller = new AbortController();
    let active = true;
    const isCurrent = () =>
      active &&
      latestRequest.current === requestId &&
      isCurrentRevision(revision);
    async function check() {
      try {
        const data = await fetchCartCheck(items, controller.signal);
        if (isCurrent()) setResult({ key, status: "success", data });
      } catch {
        if (isCurrent()) setResult({ key, status: "error" });
      }
    }
    const timer = immediate
      ? undefined
      : window.setTimeout(() => void check(), CART_CHECK_DELAY_MS);
    if (immediate) void check();
    return () => {
      active = false;
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [items, revision, ready, open, opening, retry, key, isCurrentRevision]);

  const current = open && result?.key === key ? result : null;
  return {
    data: current?.status === "success" ? current.data : null,
    error: current?.status === "error",
    loading: items.length > 0 && current === null,
    retry: () => setRetry((value) => value + 1),
    checkForSubmission: async () => {
      const snapshot = getSnapshot();
      if (!snapshot.ready || snapshot.items.length === 0) return null;
      const requestId = ++latestRequest.current;
      const requestKey = `${opening}:${snapshot.revision}:${retry}`;
      try {
        const data = await fetchCartCheck(snapshot.items);
        if (
          getSnapshot().revision !== snapshot.revision ||
          latestRequest.current !== requestId
        )
          return null;
        setResult({ key: requestKey, status: "success", data });
        return { ...snapshot, data };
      } catch {
        if (
          getSnapshot().revision === snapshot.revision &&
          latestRequest.current === requestId
        ) {
          setResult({ key: requestKey, status: "error" });
        }
        throw new Error("Cart check failed");
      }
    },
  };
}
