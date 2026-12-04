import Image from "next/image";
import { Button } from "@/components/ui/Button";

interface HeroProps {
  eyebrow: string;
  title: string;
  description: string;
  image: { src: string; alt: string };
  primaryAction: { href: string; label: string };
  secondaryAction: { href: string; label: string };
}

export function Hero({
  eyebrow,
  title,
  description,
  image,
  primaryAction,
  secondaryAction,
}: HeroProps) {
  return (
    <section
      className="relative flex min-h-screen flex-col gap-8 overflow-hidden bg-hero pt-28 text-white lg:gap-0 lg:pt-0"
      aria-labelledby="hero-title"
    >
      <div className="relative mx-auto w-full max-w-page shrink-0 px-5 sm:px-10 lg:grid lg:min-h-screen lg:grid-cols-12 lg:items-center lg:gap-5">
        <div className="relative z-10 shrink-0 lg:col-span-5 lg:-translate-y-8 lg:py-28">
          <p className="text-xs tracking-eyebrow text-gold-light uppercase sm:text-nav">
            {eyebrow}
          </p>
          <h1 id="hero-title" className="mt-6 font-serif text-hero font-normal">
            {title}
          </h1>
          <p className="mt-6 max-w-md text-sm leading-relaxed font-light tracking-body text-white/80">
            {description}
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Button href={primaryAction.href} variant="inverse" size="l" arrow>
              {primaryAction.label}
            </Button>
            <Button
              href={secondaryAction.href}
              variant="outline-gold"
              size="l"
              className="text-gold-light!"
            >
              {secondaryAction.label}
            </Button>
          </div>
        </div>
      </div>
      <div className="pointer-events-none relative w-full aspect-square grow shrink-0 mask-hero-edge lg:absolute lg:inset-x-0 lg:top-(--header-h) lg:bottom-0 lg:aspect-auto">
        <div className="relative mx-auto h-full w-full max-w-page">
          <div className="absolute inset-0 lg:left-5/12">
            <div className="absolute top-0 left-1/2 aspect-square h-full -translate-x-1/2 scale-110">
              <Image
                src={image.src}
                alt={image.alt}
                fill
                preload
                unoptimized
                sizes="(min-width: 1024px) 65vw, 110vw"
                className="object-contain"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
