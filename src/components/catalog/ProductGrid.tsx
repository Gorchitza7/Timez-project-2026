import type { Product } from "@/lib/validation/product";
import { Button } from "@/components/ui/Button";
import { ProductCard } from "./ProductCard";
import { AddToCartButton } from "@/components/cart/AddToCartButton";

export function ProductGrid({ products }: { products: readonly Product[] }) {
  if (products.length === 0)
    return (
      <div className="py-16 text-center">
        <h2 className="font-serif text-3xl font-normal">Товары не найдены</h2>
        <div className="mx-auto mt-6 max-w-xs">
          <Button href="/catalog">Сбросить фильтры</Button>
        </div>
      </div>
    );
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-10">
      {products.map((product, index) => (
        <ProductCard
          headingLevel="h2"
          key={product.id}
          href={`/product/${product.slug}`}
          brand={product.brand.name}
          name={product.name}
          price={product.price}
          availability={product.availability}
          action={
            <AddToCartButton
              productId={product.id}
              availability={product.availability}
            />
          }
          imageSrc={product.photos[0]?.path}
          // На мобильном первый ряд — одна карточка; остальные загружает viewport.
          imageLoading={index === 0 ? "eager" : "lazy"}
          characteristics={product.characteristics}
        />
      ))}
    </div>
  );
}
