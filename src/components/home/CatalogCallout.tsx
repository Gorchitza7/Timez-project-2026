import { Button } from "@/components/ui/Button";
import { formatModelCount } from "@/lib/format";

interface CatalogCalloutProps {
  availableModelCount: number;
}

export function CatalogCallout({ availableModelCount }: CatalogCalloutProps) {
  return (
    <section
      className="bg-white pb-16 sm:pb-20"
      aria-labelledby="catalog-callout-title"
    >
      <div className="mx-auto max-w-page px-5 sm:px-10">
        <div className="flex flex-col items-start gap-8 border border-gold/25 bg-noir p-8 text-white sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-eyebrow tracking-eyebrow text-gold-light uppercase">
              Каталог
            </p>
            <h2
              id="catalog-callout-title"
              className="mt-3 font-serif text-h3 font-normal"
            >
              Все часы и аксессуары
            </h2>
            <p className="mt-3 text-sm text-white/80">
              Доступно: {formatModelCount(availableModelCount)}
            </p>
          </div>
          <Button
            href="/catalog"
            variant="inverse"
            size="l"
            arrow
            className="shrink-0"
          >
            Смотреть каталог
          </Button>
        </div>
      </div>
    </section>
  );
}
