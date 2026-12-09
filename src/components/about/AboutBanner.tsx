import Image from "next/image";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";

export function AboutBanner({ image }: { image?: string }) {
  return (
    <header className="w-full overflow-hidden bg-black text-white">
      <div className="relative mx-auto flex min-h-60 max-w-page flex-col justify-center px-5 py-10 sm:px-10 md:min-h-75 lg:min-h-90">
        {image ? (
          <div className="pointer-events-none absolute inset-y-0 right-5 left-1/2 overflow-hidden sm:right-10">
            <Image
              src={image}
              alt=""
              width={1024}
              height={1024}
              sizes="(min-width: 1024px) 540px, (min-width: 768px) 450px, 240px"
              preload
              className="absolute top-1/2 right-0 h-full w-auto max-w-none -translate-y-1/2 object-contain md:h-3/2"
            />
          </div>
        ) : null}
        <div className="relative w-1/2 space-y-4 pr-4">
          <Breadcrumbs
            items={[{ label: "Главная", href: "/" }, { label: "О нас" }]}
            tone="dark"
          />
          <h1 className="font-serif text-h1 font-normal">О нас</h1>
        </div>
      </div>
    </header>
  );
}
