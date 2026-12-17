import Image from "next/image";
import Link from "next/link";
import { Badge } from "../ui/Badge";
import { formatModelCount } from "@/lib/format";

export interface BrandCardProps {
  href: string;
  name: string;
  eyebrow?: string;
  description?: string;
  availableModelCount: number;
  imageSrc?: string | null;
  imageAlt?: string;
  gradientVariant: 1 | 2 | 3 | 4;
  compact?: boolean;
  imageLoading?: "eager" | "lazy";
}
const backgrounds = {
  1: "bg-brand-one",
  2: "bg-brand-two",
  3: "bg-brand-three",
  4: "bg-brand-four",
} as const;
export function BrandCard({
  href,
  name,
  eyebrow,
  description,
  availableModelCount,
  imageSrc,
  imageAlt,
  gradientVariant,
  compact = false,
  imageLoading = "lazy",
}: BrandCardProps) {
  const Heading = compact ? "h3" : "h2";
  return (
    <Link
      href={href}
      className={`group relative flex min-h-95 flex-col overflow-hidden border border-gold/25 text-white ${compact ? "p-6" : "p-8 sm:min-h-brand sm:p-12"} ${backgrounds[gradientVariant]}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -bottom-16 size-80 rounded-full border border-gold/15"
      />
      <div className="relative z-10 flex items-start justify-between gap-4">
        {eyebrow ? (
          <p className="min-w-0 max-w-48 flex-1 text-micro tracking-pill text-white/75 uppercase">
            {eyebrow}
          </p>
        ) : null}
        {compact ? (
          <span className="shrink-0 text-micro text-white/80">
            В наличии: {availableModelCount}
          </span>
        ) : (
          <Badge variant="model-count" className="shrink-0 text-gold-light!">
            {availableModelCount === 0
              ? "Моделей пока нет"
              : `${formatModelCount(availableModelCount)} в наличии`}
          </Badge>
        )}
      </div>
      <div className="relative my-6 flex flex-1 items-center justify-center">
        {imageSrc ? (
          <div
            className={`relative aspect-square w-56 max-w-full ${compact ? "" : "sm:w-64"}`}
          >
            <Image
              src={imageSrc}
              alt={imageAlt ?? name}
              fill
              loading={imageLoading}
              unoptimized
              sizes={compact ? "224px" : "(min-width: 640px) 256px, 224px"}
              className="object-contain transition-transform duration-700 ease-boutique group-hover:scale-104 group-focus-visible:scale-104"
            />
          </div>
        ) : null}
      </div>
      <div
        className={`relative z-10 flex gap-5 border-t border-white/15 pt-6 ${compact ? "items-center justify-between" : "flex-col xl:flex-row xl:items-end xl:justify-between"}`}
      >
        <div className="min-w-0 flex-1">
          <Heading
            className={`font-display font-normal tracking-label wrap-break-word uppercase transition-colors duration-300 group-hover:text-gold group-focus-visible:text-gold ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`}
          >
            {name}
          </Heading>
          {description ? (
            <p className="mt-2 max-w-sm text-xs text-white/75">{description}</p>
          ) : null}
        </div>
        <span className="inline-flex shrink-0 items-center gap-3 text-eyebrow tracking-action text-gold-light uppercase">
          {compact ? null : "Смотреть коллекцию "}
          <span
            aria-hidden="true"
            className="transition-transform duration-300 group-hover:translate-x-1.5 group-focus-visible:translate-x-1.5"
          >
            →
          </span>
        </span>
      </div>
    </Link>
  );
}
