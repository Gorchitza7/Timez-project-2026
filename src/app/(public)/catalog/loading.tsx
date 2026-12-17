import { PageHeader } from "@/components/layout/PageHeader";

export default function CatalogLoading() {
  return (
    <main className="bg-white pt-16 sm:pt-20" aria-busy="true">
      <PageHeader
        title="Все часы и аксессуары"
        breadcrumbs={[{ label: "Главная", href: "/" }, { label: "Каталог" }]}
        description="Выберите бренд и категорию, чтобы посмотреть товары каталога."
      />
      <p role="status" className="sr-only">
        Загрузка каталога…
      </p>
      <div className="mx-auto max-w-page px-5 sm:px-10" aria-hidden="true">
        <div className="flex flex-col gap-4 border-b border-noir/10 py-6 xl:flex-row xl:flex-wrap xl:items-start">
          <div className="min-w-0 space-y-4 xl:flex-1 xl:basis-128">
            {[0, 1].map((row) => (
              <div
                key={row}
                className="flex gap-2 overflow-hidden p-1 md:flex-wrap"
              >
                {Array.from({ length: row === 0 ? 5 : 6 }, (_, item) => (
                  <div
                    key={item}
                    className={`h-11 shrink-0 bg-fog ${row === 0 ? "w-28" : "w-36"}`}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="flex w-auto min-w-0 max-w-full shrink-0 items-center justify-start gap-4 p-1 text-xs uppercase tracking-pill max-xl:flex-wrap max-xl:self-start xl:justify-between">
            <div className="h-4 w-26 shrink-0 bg-fog" />
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-4 w-24 shrink-0 bg-fog" />
              <div className="min-w-0 overflow-hidden p-1">
                <div className="h-9.5 w-110 bg-fog" />
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 py-12 sm:grid-cols-2 sm:py-16 lg:grid-cols-3 lg:gap-10">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="border border-noir/10">
              <div className="p-7">
                <div className="mb-4 h-6.5 bg-fog" />
                <div className="aspect-square bg-fog" />
              </div>
              <div className="flex flex-col gap-4 border-t border-noir/10 p-6">
                <div className="w-3/4 bg-fog text-card-title">
                  <div className="h-lh" />
                  <div className="h-lh sm:hidden" />
                </div>
                <div className="h-6 w-24 bg-fog" />
                <div className="h-11.5 bg-fog" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
