interface BannerProps {
  eyebrow: string;
  title: string;
  description: string;
}

export function Banner({ eyebrow, title, description }: BannerProps) {
  return (
    <section
      className="border-y border-gold/25 bg-banner px-5 py-24 sm:px-10 sm:py-28"
      aria-labelledby="banner-title"
    >
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-eyebrow leading-loose tracking-wide text-white/70 uppercase">
          {eyebrow}
        </p>
        <h2
          id="banner-title"
          className="mt-4 font-serif text-banner font-normal text-gold"
        >
          {title}
        </h2>
        <p className="mt-4 text-sm leading-relaxed font-light text-white/90 sm:text-base">
          {description}
        </p>
      </div>
    </section>
  );
}
