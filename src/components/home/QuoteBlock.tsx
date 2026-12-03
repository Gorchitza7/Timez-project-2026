interface QuoteBlockProps {
  text: string;
  caption: string;
}

export function QuoteBlock({ text, caption }: QuoteBlockProps) {
  return (
    <section
      className="border-b border-noir/8 bg-white px-5 py-20 sm:px-10 sm:py-24"
      aria-label="Философия TIMEZ"
    >
      <figure className="mx-auto max-w-4xl text-center">
        <span
          aria-hidden="true"
          className="block font-serif text-5xl leading-none text-gold"
        >
          “
        </span>
        <blockquote className="mt-4 font-serif text-quote font-normal text-noir">
          {text}
        </blockquote>
        <figcaption className="mt-6 text-eyebrow tracking-quote text-noir/60 uppercase">
          {caption}
        </figcaption>
      </figure>
    </section>
  );
}
