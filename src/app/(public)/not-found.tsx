import { Button } from "@/components/ui/Button";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "404 — Страница не найдена | TIMEZ" },
  description:
    "Страница TIMEZ не найдена. Перейдите в каталог часов и аксессуаров.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="bg-hero flex min-h-screen flex-col items-center justify-center gap-6 px-5 pt-20 pb-16 text-center text-white">
      <p className="font-display text-7xl text-gold">404</p>
      <h1 className="font-serif text-3xl font-normal">Страница не найдена</h1>
      <Button href="/catalog" size="l" variant="inverse">
        В каталог
      </Button>
    </main>
  );
}
