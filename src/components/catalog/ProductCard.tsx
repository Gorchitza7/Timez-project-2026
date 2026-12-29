import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "../ui/Badge";
import { formatPrice } from "@/lib/format";
import { availabilityLabels, type Availability } from "@/lib/constants";
import type { BadgeProps } from "../ui/Badge";

export interface ProductCardProps {
  href: string;
  brand: string;
  name: string;
  price: number;
  availability: Availability;
  imageSrc?: string | null;
  /** Вызывающий компонент передаёт disabled-действие для OUT_OF_STOCK. */
  action?: ReactNode;
  imageSizes?: string;
  imageLoading?: "eager" | "lazy";
  headingLevel?: "h2" | "h3";
  characteristics?: readonly { name: string; value: string }[];
}
const availabilityVariants: Record<Availability, BadgeProps["variant"]> = {
  IN_STOCK: "in_stock",
  ON_ORDER: "on_order",
  OUT_OF_STOCK: "out_of_stock",
};
export function ProductCard({
  href,
  brand,
  name,
  price,
  availability,
  imageSrc,
  action,
  characteristics = [],
  imageSizes = "(min-width: 1480px) 382px, (min-width: 1024px) calc((100vw - 334px) / 3), (min-width: 640px) calc(50vw - 110px), calc(100vw - 98px)",
  imageLoading = "lazy",
  headingLevel: Heading = "h3",
}: ProductCardProps) {
  return (
    <article className="group @container flex h-full min-w-0 flex-col border border-noir/10 bg-white transition-colors duration-300 hover:border-gold focus-within:border-gold">
      <div className="relative shrink-0 bg-surface p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-micro font-semibold uppercase tracking-label text-emerald">
            {brand}
          </span>
          <Badge variant={availabilityVariants[availability]}>
            {availabilityLabels[availability]}
          </Badge>
        </div>
        <Link
          href={href}
          aria-label={`${brand} ${name}`}
          className="block after:absolute after:inset-0"
        >
          <div
            className={`relative aspect-square overflow-hidden ${availability === "OUT_OF_STOCK" ? "opacity-70" : ""}`}
          >
            <Image
              src={imageSrc || "/placeholder-product.svg"}
              alt={`${brand} ${name}`}
              fill
              sizes={imageSizes}
              loading={imageLoading}
              className="object-contain transition-transform duration-500 ease-boutique group-hover:scale-105 group-focus-within:scale-105"
            />
          </div>
        </Link>
      </div>
      <div className="flex flex-1 flex-col gap-4 border-t border-noir/10 bg-white p-6">
        <Heading className="font-serif lining-nums text-lg font-normal wrap-normal @3xs:text-card-title">
          <Link href={href} className="hover:text-emerald">
            {name.replaceAll("-", "\u2011")}
          </Link>
        </Heading>
        {characteristics.length > 0 ? (
          <p className="text-xs text-noir/70">
            {characteristics
              .slice(0, 3)
              .map((item) => item.value)
              .join(" · ")}
          </p>
        ) : null}
        <p className="mt-auto text-base font-semibold text-noir">
          {formatPrice(price)}
        </p>
        {action != null ? <div>{action}</div> : null}
      </div>
    </article>
  );
}
