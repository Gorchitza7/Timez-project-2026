"use client";

import Image from "next/image";
import { useState } from "react";

export interface GalleryProps {
  photos: readonly { path: string; position: number }[];
  productName: string;
}

export function Gallery({ photos, productName }: GalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activePhoto = photos[activeIndex];

  return (
    <section
      aria-label={`Фотографии: ${productName}`}
      className="bg-product-stage flex min-h-115 min-w-0 flex-col items-center justify-center gap-6 p-8 lg:min-h-product-stage lg:p-16"
    >
      <div className="relative aspect-square w-full max-w-120 lg:max-w-160">
        <Image
          src={activePhoto?.path ?? "/placeholder-product.svg"}
          alt={
            activePhoto
              ? `${productName} — фото ${activeIndex + 1}`
              : `${productName} — фото отсутствует`
          }
          fill
          sizes="(min-width: 1536px) 640px, (min-width: 1024px) calc(50vw - 128px), (min-width: 544px) 480px, calc(100vw - 64px)"
          loading={activeIndex === 0 ? "eager" : "lazy"}
          fetchPriority={activeIndex === 0 ? "high" : "auto"}
          className="object-contain"
        />
      </div>
      {photos.length > 1 ? (
        <div
          className="flex max-w-full flex-wrap justify-center gap-3"
          aria-label="Выбор фотографии"
        >
          {photos.map((photo, index) => (
            <button
              key={`${photo.path}-${photo.position}`}
              type="button"
              aria-label={`Показать фото ${index + 1}: ${productName}`}
              aria-pressed={activeIndex === index}
              onClick={() => setActiveIndex(index)}
              className={`relative size-16 shrink-0 border-2 p-1 ${activeIndex === index ? "border-gold" : "border-white/20 hover:border-white/60"}`}
            >
              <Image
                src={photo.path}
                alt=""
                fill
                sizes="64px"
                className="object-contain p-1"
              />
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
