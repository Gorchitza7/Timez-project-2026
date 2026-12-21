"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MenuProduct } from "@/lib/validation/product";
import type { MenuLinksProps } from "./MobileMenu";
import { WatchesDropdown } from "./WatchesDropdown";

export interface HeaderProps extends MenuLinksProps {
  popularProducts: readonly MenuProduct[];
  cartSlot?: ReactNode;
}

export function Header({
  popularProducts,
  brands,
  categories,
  cartSlot,
}: HeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrollState, setScrollState] = useState<"top" | "pinned" | "hidden">(
    "top",
  );
  const opener = useRef<HTMLButtonElement | null>(null);
  const desktopButton = useRef<HTMLButtonElement>(null);
  const mobileButton = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const state = open
    ? "pinned"
    : pathname !== "/" && scrollState === "top"
      ? "pinned"
      : scrollState;

  useEffect(() => {
    let previousY = window.scrollY;
    let frame = 0;
    const update = () => {
      const y = Math.max(0, window.scrollY);
      const scrollingUp = y < previousY;
      const scrollingDown = y > previousY;
      setScrollState((previous) =>
        y <= 40
          ? "top"
          : scrollingUp
            ? "pinned"
            : scrollingDown && y > 120
              ? "hidden"
              : previous === "top"
                ? "pinned"
                : previous,
      );
      previousY = y;
      frame = 0;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(() => {
      setScrollState(window.scrollY <= 40 ? "top" : "pinned");
      frame = 0;
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [pathname]);

  function closeWithFocus() {
    setOpen(false);
    const target = opener.current?.getClientRects().length
      ? opener.current
      : window.matchMedia("(min-width: 64rem)").matches
        ? desktopButton.current
        : mobileButton.current;
    target?.focus();
  }

  useEffect(() => {
    if (!open) return;
    document.getElementById(menuId)?.scrollTo({ top: 0, behavior: "instant" });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        const target = opener.current?.getClientRects().length
          ? opener.current
          : window.matchMedia("(min-width: 64rem)").matches
            ? desktopButton.current
            : mobileButton.current;
        target?.focus();
      }
      if (event.key === "Tab") {
        const elements = Array.from(
          root.current?.querySelectorAll<HTMLElement>("a[href], button") ?? [],
        ).filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.closest("[inert]") &&
            element.getClientRects().length > 0,
        );
        const first = elements[0];
        const last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, menuId]);

  const watchesActive =
    pathname === "/catalog" || pathname.startsWith("/product/");
  return (
    <div ref={root}>
      <header
        data-state={state}
        data-surface={
          pathname === "/" && state === "top" ? "transparent" : "solid"
        }
        className="site-header fixed inset-x-0 top-0 z-50 h-(--header-h) border-b text-white"
      >
        <div className="mx-auto grid h-full max-w-page grid-cols-3 items-center px-5 sm:px-10">
          <nav
            aria-label="Основная навигация"
            className="hidden items-center gap-8 text-nav text-white/95 lg:flex xl:gap-10"
          >
            <button
              ref={desktopButton}
              type="button"
              aria-expanded={open}
              aria-controls={menuId}
              data-active={open || watchesActive}
              className="header-link inline-flex min-h-11 items-center gap-2 whitespace-nowrap"
              onClick={(event) => {
                opener.current = event.currentTarget;
                setOpen(!open);
              }}
            >
              Часы{" "}
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className={`size-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
              >
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
            <Link
              href="/brands"
              aria-current={pathname === "/brands" ? "page" : undefined}
              data-active={pathname === "/brands"}
              className="header-link inline-flex min-h-11 items-center"
              onClick={() => setOpen(false)}
            >
              Бренды
            </Link>
            <Link
              href="/about"
              aria-current={pathname === "/about" ? "page" : undefined}
              data-active={pathname === "/about"}
              className="header-link inline-flex min-h-11 items-center whitespace-nowrap"
              onClick={() => setOpen(false)}
            >
              О нас
            </Link>
          </nav>
          <button
            ref={mobileButton}
            type="button"
            aria-label={open ? "Закрыть меню" : "Открыть меню"}
            aria-expanded={open}
            aria-controls={menuId}
            className="flex size-11 items-center justify-center justify-self-start hover:text-gold-light lg:hidden"
            onClick={(event) => {
              opener.current = event.currentTarget;
              setOpen(!open);
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="size-6"
            >
              <path
                d={open ? "m6 6 12 12M6 18 18 6" : "M3 6h18M3 12h18M3 18h18"}
              />
            </svg>
          </button>
          <div className="flex min-h-11 flex-col items-center justify-center justify-self-center">
            <Link
              href="/"
              aria-label="TIMEZ — главная"
              className="relative touch-target font-display text-2xl font-medium tracking-logo hover:text-gold-light"
              onClick={() => setOpen(false)}
            >
              TIMEZ
            </Link>
            <span className="text-logo-caption tracking-action whitespace-nowrap text-gold-light uppercase">
              Часовой бутик
            </span>
          </div>
          <div
            className="flex min-h-11 min-w-11 items-center justify-end justify-self-end"
            onClick={() => setOpen(false)}
          >
            {cartSlot}
          </div>
        </div>
      </header>
      <div
        aria-hidden="true"
        data-open={open}
        className="menu-backdrop fixed inset-x-0 top-(--header-h) bottom-0 z-30 bg-noir/65 backdrop-blur-sm"
        onClick={closeWithFocus}
      />
      <WatchesDropdown
        pathname={pathname}
        id={menuId}
        open={open}
        popularProducts={popularProducts}
        brands={brands}
        categories={categories}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
