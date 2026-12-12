import { ProductCard } from "@/components/catalog/ProductCard";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import type { Product } from "@/lib/validation/product";
import { ProductRail } from "./ProductRail";

export function PopularProducts({
  products,
}: {
  products: readonly Product[];
}) {
  return (
    <section
      className="bg-white py-20 sm:py-24"
      aria-labelledby="popular-title"
    >
      <div className="mx-auto max-w-page px-5 sm:px-10">
        <ProductRail>
          {products.map((product) => (
            <li
              key={product.id}
              className="w-popular-mobile shrink-0 sm:w-popular-tablet lg:w-popular-desktop"
            >
              <ProductCard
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
                characteristics={product.characteristics}
                imageSizes="(min-width: 1024px) 330px, (min-width: 640px) 310px, 275px"
              />
            </li>
          ))}
        </ProductRail>
        {products.length === 0 ? (
          <p className="mt-6 text-emerald">Товаров пока нет.</p>
        ) : null}
      </div>
    </section>
  );
}
