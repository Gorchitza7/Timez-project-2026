"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

const SCROLL_STEP = 355;

export function ProductRail({ children }: { children: ReactNode }) {
  const railRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const update = () => {
      const start = rail.scrollLeft <= 1;
      const end = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
      setEdges((previous) =>
        previous.start === start && previous.end === end
          ? previous
          : { start, end },
      );
    };
    update();
    rail.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    for (const item of rail.children) observer.observe(item);
    return () => {
      rail.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [children]);

  function scroll(direction: number) {
    railRef.current?.scrollBy({
      left: direction * SCROLL_STEP,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  const buttonClass =
    "inline-flex size-11 shrink-0 items-center justify-center border border-noir/20 text-noir transition-colors enabled:hover:bg-noir enabled:hover:text-white disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-eyebrow tracking-eyebrow text-emerald uppercase">
            Из каталога TIMEZ
          </p>
          <h2
            id="popular-title"
            className="mt-3 font-serif text-h2 font-normal"
          >
            Популярные модели
          </h2>
        </div>
        <div className="flex gap-3" aria-label="Управление лентой товаров">
          <button
            type="button"
            className={buttonClass}
            aria-label="Предыдущие товары"
            aria-controls="popular-rail"
            disabled={edges.start}
            onClick={() => scroll(-1)}
          >
            ←
          </button>
          <button
            type="button"
            className={buttonClass}
            aria-label="Следующие товары"
            aria-controls="popular-rail"
            disabled={edges.end}
            onClick={() => scroll(1)}
          >
            →
          </button>
        </div>
      </div>
      <ul
        ref={railRef}
        id="popular-rail"
        aria-labelledby="popular-title"
        tabIndex={0}
        className="no-scrollbar flex gap-6 overflow-x-auto p-1"
      >
        {children}
      </ul>
    </>
  );
}
