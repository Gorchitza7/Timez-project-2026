"use client";

import { Button } from "@/components/ui/Button";
import Link from "next/link";

export default function PublicError({ reset }: { reset: () => void }) {
  return (
    <main className="bg-hero flex min-h-screen flex-col items-center justify-center gap-6 px-5 pt-20 pb-16 text-center text-white">
      <h1 className="font-serif text-3xl font-normal">Что-то пошло не так</h1>
      <Button onClick={reset} size="l" variant="inverse">
        Попробовать снова
      </Button>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center underline hover:text-gold-light"
      >
        На главную
      </Link>
    </main>
  );
}
