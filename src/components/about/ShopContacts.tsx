import { formatPhone } from "@/lib/format";
import type { ShopInfo } from "@/lib/validation/shop-info";

const contactFields = [
  { key: "address", label: "Адрес" },
  { key: "phone", label: "Телефон" },
  { key: "email", label: "Email" },
  { key: "workingHours", label: "Часы работы" },
  { key: "telegram", label: "Telegram" },
  { key: "instagram", label: "Instagram" },
] as const;

export function ShopContacts({ contacts }: { contacts: ShopInfo["contacts"] }) {
  const fields = contactFields.filter(({ key }) => contacts[key].trim());
  if (!fields.length) return null;
  return (
    <section
      aria-labelledby="shop-contacts-title"
      className="min-w-0 text-noir lg:col-span-4 lg:col-start-9"
    >
      <div>
        <h2
          id="shop-contacts-title"
          className="mb-6 font-serif text-3xl sm:text-4xl"
        >
          Контакты
        </h2>
        <dl className="max-w-3xl space-y-3">
          {fields.map(({ key, label }) => {
            const value = contacts[key].trim();
            const external = key === "telegram" || key === "instagram";
            const href =
              key === "phone"
                ? `tel:${value.replace(/[\s().-]/g, "")}`
                : key === "email"
                  ? `mailto:${value}`
                  : external
                    ? value
                    : undefined;
            const display =
              key === "phone" ? formatPhone(value) : external ? label : value;
            return (
              <div key={key} className="min-w-0">
                <dt className="sr-only">{label}</dt>
                <dd className="text-sm leading-relaxed break-words whitespace-pre-line text-noir/75">
                  {href ? (
                    <a
                      href={href}
                      target={external ? "_blank" : undefined}
                      rel={external ? "noopener noreferrer" : undefined}
                      className="inline-block text-emerald decoration-gold underline-offset-4 hover:underline"
                    >
                      {display}
                    </a>
                  ) : (
                    display
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}
