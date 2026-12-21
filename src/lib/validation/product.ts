import { z } from "zod";
import { Availability } from "@/lib/constants";

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const brandSchema = z.strictObject({
  slug: slugSchema,
  name: z.string().min(1),
  imagePath: z.string().min(1).nullable(),
  showOnBrandsPage: z.boolean(),
});

export const categorySchema = z.strictObject({
  slug: slugSchema,
  name: z.string().min(1),
});

export const productDataSchema = z.strictObject({
  // Seed (пункт 15) сохраняет эти ID: на них будет ссылаться корзина.
  id: z.string().min(1),
  slug: slugSchema,
  name: z.string().min(1),
  brandSlug: slugSchema,
  categorySlug: slugSchema,
  price: z.number().nonnegative(),
  availability: z.enum(Availability),
  description: z.string(),
  characteristics: z.array(
    z.strictObject({ name: z.string().min(1), value: z.string().min(1) }),
  ),
  photos: z.array(
    z.strictObject({
      path: z.string().min(1),
      position: z.int().nonnegative(),
    }),
  ),
});

export const catalogDataSchema = z
  .strictObject({
    products: z.array(productDataSchema),
    brands: z.array(brandSchema),
    categories: z.array(categorySchema),
  })
  .superRefine((data, ctx) => {
    for (const key of ["products", "brands", "categories"] as const) {
      const slugs = new Set<string>();
      data[key].forEach((item, index) => {
        if (slugs.has(item.slug)) {
          ctx.addIssue({
            code: "custom",
            path: [key, index, "slug"],
            message: "Slug должен быть уникальным",
          });
        }
        slugs.add(item.slug);
      });
    }
    const ids = new Set<string>();
    const brands = new Set(data.brands.map((brand) => brand.slug));
    const categories = new Set(
      data.categories.map((category) => category.slug),
    );
    data.products.forEach((product, index) => {
      if (ids.has(product.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["products", index, "id"],
          message: "ID должен быть уникальным",
        });
      }
      ids.add(product.id);
      if (!brands.has(product.brandSlug)) {
        ctx.addIssue({
          code: "custom",
          path: ["products", index, "brandSlug"],
          message: "Бренд не найден",
        });
      }
      if (!categories.has(product.categorySlug)) {
        ctx.addIssue({
          code: "custom",
          path: ["products", index, "categorySlug"],
          message: "Категория не найдена",
        });
      }
    });
  });

export const listProductsOptionsSchema = z.strictObject({
  brand: z.string().optional(),
  category: z.string().optional(),
  sort: z.enum(["default", "price_asc", "price_desc"]).optional(),
  page: z.int().positive().optional(),
});

export type Brand = z.infer<typeof brandSchema>;
export type Category = z.infer<typeof categorySchema>;
export type ListProductsOptions = z.infer<typeof listProductsOptionsSchema>;
export type Product = Omit<
  z.infer<typeof productDataSchema>,
  "brandSlug" | "categorySlug"
> & {
  brand: Brand;
  category: Category;
};
export type BrandWithCount = Brand & { availableProductCount: number };

export interface ProductPage {
  products: Product[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MenuProduct {
  id: string;
  slug: string;
  name: string;
  price: number;
  brand: { name: string };
  photos: { path: string }[];
}
