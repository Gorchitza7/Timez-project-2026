import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/product/Gallery";
import { Characteristics } from "@/components/product/Characteristics";
import { ProductPurchase } from "@/components/cart/ProductPurchase";
import { SimilarProducts } from "@/components/product/SimilarProducts";
import { Badge, type BadgeProps } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Availability, availabilityLabels } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import {
  getProductBySlug,
  getSimilarProducts,
} from "@/server/catalog/products";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

const badgeVariants: Record<Availability, BadgeProps["variant"]> = {
  [Availability.IN_STOCK]: "in_stock",
  [Availability.ON_ORDER]: "on_order",
  [Availability.OUT_OF_STOCK]: "out_of_stock",
};

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();
  const name =
    product.brand.slug === "timez"
      ? product.name
      : `${product.brand.name} ${product.name}`;
  return {
    title: `${name} — ${formatPrice(product.price)}`,
    description: `${name} в каталоге TIMEZ. Цена — ${formatPrice(product.price)}. ${availabilityLabels[product.availability]}. Фотографии и информация о товаре.`,
    alternates: { canonical: `/product/${product.slug}` },
    openGraph: {
      type: "website",
      locale: "ru_UA",
      siteName: "TIMEZ",
      title: `${name} — ${formatPrice(product.price)} | TIMEZ`,
      description: `${name}. ${formatPrice(product.price)}. ${availabilityLabels[product.availability]}.`,
      url: `/product/${product.slug}`,
      images: product.photos[0]
        ? [{ url: product.photos[0].path, alt: name }]
        : [],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const similarProducts = await getSimilarProducts(slug);
  const isAccessory = product.category.slug === "accessories";
  const name =
    product.brand.slug === "timez"
      ? product.name
      : `${product.brand.name} ${product.name}`;

  return (
    <main className="bg-white pt-16 sm:pt-20">
      <div className="grid lg:grid-cols-2">
        <Gallery key={product.id} photos={product.photos} productName={name} />
        <section
          aria-labelledby="product-title"
          className="flex min-w-0 flex-col justify-center gap-6 p-6 sm:p-10 xl:p-14"
        >
          <Breadcrumbs
            tone="light"
            items={[
              { label: "Главная", href: "/" },
              { label: "Каталог", href: "/catalog" },
              isAccessory
                ? { label: "Аксессуары", href: "/catalog?category=accessories" }
                : {
                    label: product.brand.name,
                    href: `/catalog?brand=${product.brand.slug}`,
                  },
            ]}
          />
          <h1
            id="product-title"
            className="font-serif text-h3 font-normal wrap-break-word"
          >
            {name}
          </h1>
          <div>
            <Badge variant={badgeVariants[product.availability]}>
              {availabilityLabels[product.availability]}
            </Badge>
          </div>
          {product.description.trim() ? (
            <p className="text-sm leading-relaxed whitespace-pre-line text-noir/80">
              {product.description}
            </p>
          ) : null}
          <Characteristics items={product.characteristics} />
          <p className="text-price font-medium text-noir">
            {formatPrice(product.price)}
          </p>
          <ProductPurchase
            key={product.id}
            productId={product.id}
            availability={product.availability}
          />
          {product.availability === Availability.ON_ORDER ? (
            <p className="text-xs text-noir/70">
              Срок поставки уточнит менеджер
            </p>
          ) : null}
        </section>
      </div>
      <SimilarProducts products={similarProducts} />
    </main>
  );
}
