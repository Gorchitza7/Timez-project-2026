import { ShopContacts } from "./ShopContacts";
import type { ShopInfo } from "@/lib/validation/shop-info";

export function AboutContent({
  title,
  text,
  contacts,
}: Pick<ShopInfo, "title" | "text" | "contacts">) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const hasText = Boolean(title.trim() || paragraphs.length);
  const hasContacts = Object.values(contacts).some((value) => value.trim());
  if (!hasText && !hasContacts) return null;

  return (
    <section
      aria-label="О магазине"
      className="bg-white py-12 text-noir sm:py-16"
    >
      <div className="mx-auto max-w-page space-y-10 px-5 sm:px-10">
        {hasText || hasContacts ? (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
            {hasText ? (
              <div className="min-w-0 space-y-6 lg:col-span-7">
                {title.trim() ? (
                  <h2 className="max-w-3xl font-serif text-3xl sm:text-4xl">
                    {title}
                  </h2>
                ) : null}
                {paragraphs.length ? (
                  <div className="max-w-3xl space-y-4 text-sm leading-relaxed text-noir/75">
                    {paragraphs.map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            <ShopContacts contacts={contacts} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
