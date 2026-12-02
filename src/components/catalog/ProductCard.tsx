import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "../ui/Badge";
import { formatPrice } from "@/lib/format";

export type ProductAvailability = "in_stock" | "on_order" | "out_of_stock";
export interface ProductCardProps {
  href: string;
  brand: string;
  name: string;
  price: number;
  availability: ProductAvailability;
  imageSrc?: string | null;
  /** Вызывающий компонент передаёт disabled-действие для out_of_stock. */
  action: ReactNode;
  imageSizes?: string;
}
const availabilityLabels: Record<ProductAvailability, string> = {
  in_stock: "В наличии",
  on_order: "Под заказ",
  out_of_stock: "Нет в наличии",
};
export function ProductCard({
  href,
  brand,
  name,
  price,
  availability,
  imageSrc,
  action,
  imageSizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
}: ProductCardProps) {
  return (
    <article className="group min-w-0 border border-noir/10 bg-surface transition-colors duration-300 hover:border-gold focus-within:border-gold">
      <Link href={href} className="block p-7" aria-label={`${brand} ${name}`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-micro font-semibold uppercase tracking-label text-emerald">
            {brand}
          </span>
          <Badge variant={availability}>
            {availabilityLabels[availability]}
          </Badge>
        </div>
        <div
          className={`relative aspect-square overflow-hidden ${availability === "out_of_stock" ? "opacity-70" : ""}`}
        >
          <Image
            src={imageSrc || "/placeholder-product.svg"}
            alt={`${brand} ${name}`}
            fill
            sizes={imageSizes}
            className="object-contain transition-transform duration-500 ease-boutique group-hover:scale-105 group-focus-within:scale-105"
          />
        </div>
      </Link>
      <div className="grid gap-4 border-t border-noir/10 bg-white p-6">
        <h3 className="font-serif text-card-title font-normal wrap-break-word">
          <Link href={href} className="hover:text-emerald">
            {name}
          </Link>
        </h3>
        <p className="text-base font-semibold text-noir">
          {formatPrice(price)}
        </p>
        <div>{action}</div>
      </div>
    </article>
  );
}
