"use client";

import Link from "next/link";
import "./globals.css";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="ru">
      <body>
        <title>Ошибка | TIMEZ</title>
        <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-noir px-5 py-16 text-center text-white">
          <h1 className="font-serif text-3xl">Что-то пошло не так</h1>
          <button
            type="button"
            onClick={reset}
            className="min-h-11 bg-white px-6 py-3 text-noir hover:bg-gold"
          >
            Попробовать снова
          </button>
          <Link
            className="inline-flex min-h-11 items-center underline"
            href="/"
            prefetch={false}
          >
            На главную
          </Link>
        </main>
      </body>
    </html>
  );
}
