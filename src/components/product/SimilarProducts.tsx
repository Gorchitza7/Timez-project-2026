import { ProductCard } from "@/components/catalog/ProductCard";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import type { Product } from "@/lib/validation/product";

export function SimilarProducts({
  products,
}: {
  products: readonly Product[];
}) {
  if (products.length === 0) return null;
  return (
    <section
      aria-labelledby="similar-products-title"
      className="border-t border-noir/10 py-16"
    >
      <div className="mx-auto max-w-page px-5 sm:px-10">
        <h2
          id="similar-products-title"
          className="mb-10 font-serif text-h2 font-normal"
        >
          Похожие товары
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              href={`/product/${product.slug}`}
              brand={product.brand.slug === "timez" ? "" : product.brand.name}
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
              imageSizes="(min-width: 1480px) 274px, (min-width: 1024px) calc(25vw - 96px), (min-width: 640px) calc(50vw - 110px), calc(100vw - 98px)"
              characteristics={product.characteristics}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
