import "server-only";
import brandsData from "../../../prisma/data/brands.json";
import { brandSchema, type BrandWithCount } from "@/lib/validation/product";
import { listProducts } from "./products";

export async function getBrandsWithCounts(): Promise<BrandWithCount[]> {
  const brands = brandSchema.array().parse(brandsData);
  const products = await listProducts();
  return brands
    .filter((brand) => brand.showOnBrandsPage)
    .map((brand) => ({
      ...brand,
      availableProductCount: products.filter(
        (product) =>
          product.brand.slug === brand.slug &&
          product.availability !== "OUT_OF_STOCK",
      ).length,
    }));
}
