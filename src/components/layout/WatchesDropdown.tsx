import Image from "next/image";
import Link from "next/link";
import type { MenuProduct } from "@/lib/validation/product";
import { formatPrice } from "@/lib/format";
import { CatalogLinks, MobileMenu, type MenuLinksProps } from "./MobileMenu";

export interface WatchesDropdownProps extends MenuLinksProps {
  pathname: string;
  id: string;
  open: boolean;
  popularProducts: readonly MenuProduct[];
  onClose: () => void;
}

export function WatchesDropdown({
  pathname,
  id,
  open,
  popularProducts,
  brands,
  categories,
  onClose,
}: WatchesDropdownProps) {
  return (
    <nav
      id={id}
      aria-label="Каталог часов"
      inert={!open}
      aria-hidden={!open}
      data-open={open}
      className="watches-panel fixed inset-x-0 top-(--header-h) z-40 overflow-y-auto border-b border-gold/30 bg-noir text-white shadow-dropdown"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a[href]"))
          onClose();
      }}
    >
      <div className="mx-auto max-w-page px-5 py-4 sm:px-10">
        <div className="mb-4 flex gap-6 border-b border-white/12 pb-4 text-xs tracking-menu uppercase lg:hidden">
          <Link
            href="/brands"
            aria-current={pathname === "/brands" ? "page" : undefined}
            data-active={pathname === "/brands"}
            className="header-link inline-flex min-h-11 items-center"
          >
            Бренды
          </Link>
          <Link
            href="/about"
            aria-current={pathname === "/about" ? "page" : undefined}
            data-active={pathname === "/about"}
            className="header-link inline-flex min-h-11 items-center"
          >
            О нас
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-6 border-b border-white/12 pb-4">
          <Link
            href="/catalog"
            aria-current={pathname === "/catalog" ? "page" : undefined}
            data-active={
              pathname === "/catalog" || pathname.startsWith("/product/")
            }
            className="header-link group inline-flex min-h-11 shrink-0 items-center text-base text-gold md:text-lg"
          >
            Все часы{" "}
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 group-hover:translate-x-1.5"
            >
              ›
            </span>
          </Link>
          <div className="hidden flex-1 flex-wrap justify-end gap-x-5 gap-y-4 text-eyebrow tracking-action text-white/60 uppercase md:flex">
            <CatalogLinks brands={brands} categories={categories} />
          </div>
        </div>
        <MobileMenu brands={brands} categories={categories} />
        <div className="grid max-h-menu-models grid-cols-1 gap-x-6 gap-y-3 overflow-y-auto pt-4 md:grid-cols-2 lg:grid-cols-3">
          {popularProducts.map((product) => (
            <Link
              key={product.id}
              href={`/product/${product.slug}`}
              className="group flex min-w-0 items-center justify-between gap-4 p-1.5 transition-colors duration-300 hover:bg-emerald/30"
            >
              <div className="min-w-0">
                <p className="text-micro text-gold uppercase">
                  {product.brand.name}
                </p>
                <p className="mt-1 text-sm lining-nums break-words transition-colors group-hover:text-gold">
                  {product.name}
                </p>
                <p className="mt-1 text-xs text-white/50">
                  {formatPrice(product.price)}
                </p>
              </div>
              <div className="size-16 shrink-0 border border-white/10 bg-white/5 p-1.5 transition-colors group-hover:border-gold/50">
                <Image
                  src={product.photos[0]?.path ?? "/placeholder-product.svg"}
                  alt=""
                  width={64}
                  height={64}
                  className="h-full w-full object-contain"
                />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
