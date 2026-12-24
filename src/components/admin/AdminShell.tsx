"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

const links = [
  { href: "/manage-store/orders", label: "Заявки" },
  { href: "/manage-store/products", label: "Товары" },
  { href: "/manage-store/about", label: "О магазине" },
];

export function AdminShell({
  children,
  logoutAction,
}: {
  children: ReactNode;
  logoutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  return (
    <div className="min-h-dvh bg-surface text-noir">
      <header className="border-b border-gold/20 bg-noir text-white">
        <div className="mx-auto flex min-h-16 max-w-page flex-wrap items-center gap-x-6 px-5 sm:px-10">
          <Link
            href="/manage-store/orders"
            className="font-display text-xl tracking-wide"
          >
            TIMEZ{" "}
            <span className="ml-2 font-sans text-xs tracking-normal text-white/70">
              Управление
            </span>
          </Link>
          <button
            type="button"
            className="ml-auto min-h-11 px-2 text-sm hover:text-gold lg:hidden"
            aria-expanded={menu}
            aria-controls="admin-navigation"
            onClick={() => setMenu(!menu)}
          >
            Меню
          </button>
          <nav
            id="admin-navigation"
            aria-label="Управление магазином"
            className={`${menu ? "flex" : "hidden"} order-last w-full flex-col gap-2 pb-4 text-nav lg:order-none lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-6 lg:pb-0`}
          >
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenu(false)}
                aria-current={pathname.startsWith(href) ? "page" : undefined}
                className={`flex min-h-11 items-center border-b py-2 text-white/95 hover:text-gold ${pathname.startsWith(href) ? "border-gold" : "border-transparent"}`}
              >
                {label}
              </Link>
            ))}
            <Link
              href="/"
              className="flex min-h-11 items-center text-white/70 hover:text-gold"
            >
              На сайт ↗
            </Link>
          </nav>
          <form action={logoutAction} className="lg:ml-auto">
            <button
              type="submit"
              className="min-h-11 text-sm text-white/70 hover:text-gold"
            >
              Выйти
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-page px-5 py-10 sm:px-10">{children}</main>
    </div>
  );
}
