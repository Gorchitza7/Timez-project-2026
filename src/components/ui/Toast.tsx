"use client";

import { useEffect, useRef } from "react";

export interface ToastProps {
  open: boolean;
  message: string;
  kind?: "success" | "error";
  onClose: () => void;
  durationMs?: number;
}
export function Toast({
  open,
  message,
  kind = "success",
  onClose,
  durationMs = 3200,
}: ToastProps) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open || durationMs <= 0) return;
    const timer = window.setTimeout(() => closeRef.current(), durationMs);
    return () => window.clearTimeout(timer);
  }, [open, message, durationMs]);
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      aria-atomic="true"
      className={`fixed right-6 bottom-6 left-6 z-70 transition duration-300 sm:left-auto sm:max-w-sm ${open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-24 opacity-0"}`}
    >
      {open ? (
        <div className="border-l-4 border-gold bg-noir px-5 py-3.5 text-white shadow-2xl">
          <p className="mb-2 text-micro uppercase tracking-label text-gold">
            TIMEZ
          </p>
          <p className="text-sm font-light wrap-break-word">{message}</p>
        </div>
      ) : null}
    </div>
  );
}
