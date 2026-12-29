import Image from "next/image";
import Link from "next/link";

interface ShowcaseItem {
  eyebrow: string;
  caption: string;
  title: string;
  description: string;
  href: string;
  image: { src: string; alt: string };
}

interface ShowcaseSplitProps {
  items: readonly [ShowcaseItem, ShowcaseItem];
}

export function ShowcaseSplit({ items }: ShowcaseSplitProps) {
  return (
    <section className="bg-white py-12 sm:py-20" aria-label="Подборки часов">
      <h2 className="sr-only">Подборки часов</h2>
      <div className="mx-auto grid max-w-page gap-6 px-5 sm:gap-8 sm:px-10 lg:grid-cols-2">
        {items.map((item, index) => (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex min-h-130 min-w-0 flex-col border border-gold/25 p-8 text-white sm:min-h-150 sm:p-12 ${index === 0 ? "bg-showcase-one" : "bg-showcase-two"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="text-xs tracking-eyebrow text-gold-light uppercase">
                {item.eyebrow}
              </p>
              <p className="text-eyebrow text-white/60">{item.caption}</p>
            </div>
            <div className="relative my-6 min-h-64 flex-1 sm:min-h-72">
              <Image
                src={item.image.src}
                alt={item.image.alt}
                fill
                sizes="(min-width: 1480px) 586px, (min-width: 1024px) calc(50vw - 154px), (min-width: 640px) calc(100vw - 178px), calc(100vw - 106px)"
                className="object-contain drop-shadow-showcase transition-transform duration-500 ease-boutique group-hover:-translate-y-2 group-focus-visible:-translate-y-2"
              />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/15 pt-6 lg:min-h-40">
              <div className="min-w-0 flex-1 basis-48 self-start">
                <h3 className="font-serif text-h3 font-normal">{item.title}</h3>
                <p className="mt-3 max-w-sm text-xs leading-relaxed font-light text-white/75 sm:text-sm">
                  {item.description}
                </p>
              </div>
              <span className="inline-flex min-h-11 items-center gap-3 text-eyebrow tracking-action text-gold-light uppercase">
                Смотреть{" "}
                <span
                  aria-hidden="true"
                  className="transition-transform duration-300 group-hover:translate-x-1 group-focus-visible:translate-x-1"
                >
                  →
                </span>
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
