import Link from "next/link";
import { formatPhone } from "@/lib/format";
import type { Brand, Category } from "@/lib/validation/product";
import type { ShopInfo } from "@/lib/validation/shop-info";

export interface FooterProps {
  brands: readonly Brand[];
  categories: readonly Category[];
  contacts: ShopInfo["contacts"];
}

const headingClassName =
  "mb-5 text-xs font-medium tracking-eyebrow text-gold uppercase";
const linkClassName = "inline-block py-2 break-words hover:text-gold";

export function Footer({ brands, categories, contacts }: FooterProps) {
  const phone = contacts.phone.trim();
  const email = contacts.email.trim();
  const address = contacts.address.trim();
  const workingHours = contacts.workingHours.trim();
  const telegram = contacts.telegram.trim();
  const instagram = contacts.instagram.trim();
  const hasContacts = Boolean(
    phone || email || address || workingHours || telegram || instagram,
  );
  const accessories = categories.find(({ slug }) => slug === "accessories");

  return (
    <footer className="shrink-0 border-t border-gold/20 bg-noir pt-16 text-white">
      <div className="mx-auto max-w-page px-5 sm:px-10">
        <div
          className={`grid grid-cols-1 gap-10 border-b border-white/10 pb-10 ${hasContacts ? "md:grid-cols-4" : "md:grid-cols-3"}`}
        >
          <div className="min-w-0">
            <Link
              href="/"
              aria-label="TIMEZ — главная"
              className="inline-block font-display text-2xl font-medium tracking-logo hover:text-gold"
            >
              TIMEZ
            </Link>
            <p className="mt-3 text-eyebrow tracking-action text-gold uppercase">
              Часовой бутик
            </p>
          </div>
          <nav aria-label="Бренды в подвале" className="min-w-0">
            <h2 className={headingClassName}>Бренды</h2>
            <ul className="text-sm text-white/70">
              {brands.map((brand) => (
                <li key={brand.slug}>
                  <Link
                    href={`/catalog?brand=${brand.slug}`}
                    className={linkClassName}
                  >
                    {brand.name}
                  </Link>
                </li>
              ))}
              {accessories ? (
                <li>
                  <Link
                    href={`/catalog?category=${accessories.slug}`}
                    className={linkClassName}
                  >
                    {accessories.name}
                  </Link>
                </li>
              ) : null}
            </ul>
          </nav>
          <nav aria-label="Навигация в подвале" className="min-w-0">
            <h2 className={headingClassName}>Навигация</h2>
            <ul className="text-sm text-white/70">
              <li>
                <Link href="/catalog" className={linkClassName}>
                  Часы
                </Link>
              </li>
              <li>
                <Link href="/brands" className={linkClassName}>
                  Бренды
                </Link>
              </li>
              <li>
                <Link href="/about" className={linkClassName}>
                  О нас
                </Link>
              </li>
            </ul>
          </nav>
          {hasContacts ? (
            <section aria-label="Контакты магазина" className="min-w-0">
              <h2 className={headingClassName}>Контакты</h2>
              <ul className="text-sm break-words text-white/70">
                {phone ? (
                  <li>
                    <a
                      href={`tel:${phone.replace(/[\s().-]/g, "")}`}
                      className={linkClassName}
                    >
                      {formatPhone(phone)}
                    </a>
                  </li>
                ) : null}
                {email ? (
                  <li>
                    <a href={`mailto:${email}`} className={linkClassName}>
                      {email}
                    </a>
                  </li>
                ) : null}
                {address ? <li className="py-2">{address}</li> : null}
                {workingHours ? (
                  <li className="py-2 whitespace-pre-line">{workingHours}</li>
                ) : null}
                {telegram ? (
                  <li>
                    <a
                      href={telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={linkClassName}
                    >
                      Telegram
                    </a>
                  </li>
                ) : null}
                {instagram ? (
                  <li>
                    <a
                      href={instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={linkClassName}
                    >
                      Instagram
                    </a>
                  </li>
                ) : null}
              </ul>
            </section>
          ) : null}
        </div>
        <p className="py-6 text-center text-xs text-white/60">
          © {new Date().getFullYear()} TIMEZ
        </p>
      </div>
    </footer>
  );
}
