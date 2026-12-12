"use client";

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

let openDialogs = 0;
let originalOverflow = "";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  closeLabel?: string;
  variant: "modal" | "drawer";
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  initialFocusRef,
  returnFocusRef,
  fallbackFocusRef,
  closeLabel = "Закрыть окно",
  variant,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const backdropPointer = useRef(false);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const returnFocus = returnFocusRef?.current ?? previousFocus;
    const fallbackFocus = fallbackFocusRef?.current;
    dialog.showModal();
    if (openDialogs === 0) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    openDialogs += 1;
    const initialFocus = initialFocusRef?.current;
    (initialFocus && dialog.contains(initialFocus)
      ? initialFocus
      : titleRef.current
    )?.focus();
    return () => {
      dialog.close();
      openDialogs -= 1;
      if (openDialogs === 0) document.body.style.overflow = originalOverflow;
      const available = (element: HTMLElement | null | undefined) =>
        element?.isConnected &&
        !element.matches(":disabled") &&
        !element.closest("[inert], [hidden]") &&
        getComputedStyle(element).visibility !== "hidden" &&
        element.getClientRects().length > 0;
      const target = available(returnFocus) ? returnFocus : fallbackFocus;
      if (available(target)) target?.focus();
    };
  }, [open, initialFocusRef, returnFocusRef, fallbackFocusRef]);
  const drawer = variant === "drawer";
  return (
    <dialog
      ref={ref}
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPointer.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPointer.current && event.target === event.currentTarget)
          onClose();
        backdropPointer.current = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const dialog = event.currentTarget;
        const elements = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            "a[href], button, input, textarea, select, [tabindex]",
          ),
        ).filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(":disabled") &&
            !element.closest("[inert], [hidden]") &&
            element.getClientRects().length > 0,
        );
        const first = elements[0];
        const last = elements.at(-1);
        if (!first || !last) {
          event.preventDefault();
          titleRef.current?.focus();
          return;
        }
        const active = document.activeElement;
        if (
          event.shiftKey &&
          (active === first || !elements.includes(active as HTMLElement))
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (active === last || !elements.includes(active as HTMLElement))
        ) {
          event.preventDefault();
          first.focus();
        }
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-noir backdrop:bg-(--color-overlay) backdrop:backdrop-blur-sm"
    >
      <div
        className={
          drawer
            ? "ml-auto flex h-full w-full flex-col border-l border-gold/30 bg-white shadow-drawer sm:max-w-drawer"
            : "modal-panel mx-auto flex max-w-md flex-col border border-gold/30 bg-white p-8"
        }
      >
        <div
          className={`flex items-center justify-between gap-4 ${drawer ? "border-b border-noir/10 px-6 py-5" : "mb-4"}`}
        >
          <h2
            ref={titleRef}
            tabIndex={-1}
            id={`${id}-title`}
            className={
              drawer
                ? "text-xl font-normal"
                : "font-serif text-card-title font-normal"
            }
          >
            {title}
          </h2>
          <button
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-noir/60 transition-colors duration-300 enabled:not-aria-disabled:hover:bg-surface enabled:not-aria-disabled:hover:text-noir"
          >
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-full border border-noir/10 text-base"
            >
              ×
            </span>
          </button>
        </div>
        <div
          className={`min-h-0 overflow-y-auto text-sm ${drawer ? "flex-1 px-6 py-5" : ""}`}
        >
          {description ? (
            <p id={`${id}-description`} className="mb-4">
              {description}
            </p>
          ) : null}
          {children}
        </div>
        {footer ? (
          <div
            className={
              drawer
                ? "border-t border-noir/10 bg-surface p-6"
                : "mt-6 flex flex-wrap gap-4"
            }
          >
            {footer}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
