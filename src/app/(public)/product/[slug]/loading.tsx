export default function ProductLoading() {
  return (
    <main className="bg-white pt-16 sm:pt-20" aria-busy="true">
      <h1 className="sr-only">Загрузка товара</h1>
      <p role="status" className="sr-only">
        Загрузка товара…
      </p>
      <div className="grid lg:grid-cols-2" aria-hidden="true">
        <div className="flex min-h-115 min-w-0 flex-col items-center justify-center gap-6 p-8 lg:min-h-product-stage lg:p-16">
          <div className="aspect-square w-full max-w-120 bg-fog lg:max-w-160" />
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-6 p-6 sm:p-10 xl:p-14">
          <div className="h-4 w-3/4 bg-fog" />
          <div className="h-18 bg-fog text-h3 sm:h-22 lg:h-lh" />
          <div className="h-7 w-28 bg-fog" />
          <div className="h-lh w-32 bg-fog text-price" />
          <div className="flex flex-wrap items-center gap-4">
            <div className="h-11 w-30 bg-fog" />
            <div className="h-11 min-w-64 grow bg-fog" />
          </div>
        </div>
      </div>
    </main>
  );
}
