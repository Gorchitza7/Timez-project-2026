import { z } from "zod";
import { Availability } from "@/lib/constants";
import { productImagePathSchema } from "./storage";

const idSchema = z.string().trim().min(1, "Выберите значение.").max(200);
export const productPhotoInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("existing"), id: idSchema }),
  z.strictObject({ kind: z.literal("new"), path: productImagePathSchema }),
]);

// Decimal(12,2): передаём цену строкой, не округляем ошибочный ввод.
export const adminPriceSchema = z
  .string()
  .trim()
  .regex(
    /^\d{1,10}(?:[.,]\d{1,2})?$/,
    "Укажите цену до 9 999 999 999,99 ₴, не более двух знаков после запятой.",
  )
  .refine((value) => /[1-9]/.test(value), "Цена должна быть больше нуля.")
  .transform((value) => value.replace(",", "."));

export const adminProductSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, "Введите название.")
    .max(200, "Не более 200 символов."),
  brandId: idSchema,
  categoryId: idSchema,
  price: adminPriceSchema,
  availability: z.enum(Availability),
  description: z.string().trim().max(20_000, "Не более 20 000 символов."),
  characteristics: z
    .array(
      z.strictObject({
        name: z.string().trim().max(200, "Не более 200 символов."),
        value: z.string().trim().max(2_000, "Не более 2 000 символов."),
      }),
    )
    .max(100, "Не более 100 характеристик.")
    .superRefine((rows, ctx) => {
      rows.forEach((row, index) => {
        if (row.name || row.value) {
          if (!row.name)
            ctx.addIssue({
              code: "custom",
              path: [index, "name"],
              message: "Введите название характеристики.",
            });
          if (!row.value)
            ctx.addIssue({
              code: "custom",
              path: [index, "value"],
              message: "Введите значение характеристики.",
            });
        }
      });
    })
    .transform((rows) => rows.filter((row) => row.name || row.value)),
  photos: z
    .array(productPhotoInputSchema)
    .max(20, "Не более 20 фото.")
    .superRefine((photos, ctx) => {
      const keys = photos.map((photo) =>
        photo.kind === "new" ? photo.path : photo.id,
      );
      if (new Set(keys).size !== keys.length)
        ctx.addIssue({
          code: "custom",
          message: "Фото не должны повторяться.",
        });
    }),
});

export const productIdSchema = idSchema;
export const availabilityChangeSchema = z.strictObject({
  id: idSchema,
  availability: z.enum(Availability),
});
export const cancelImagesSchema = z.array(productImagePathSchema).max(20);
export type AdminProductInput = z.input<typeof adminProductSchema>;
export type AdminProductData = z.output<typeof adminProductSchema>;
export type ProductPhotoInput = z.infer<typeof productPhotoInputSchema>;
export interface AdminPhoto {
  id: string;
  path: string;
  url: string;
  position: number;
}
export interface AdminProduct extends Omit<AdminProductData, "photos"> {
  id: string;
  slug: string;
  photos: AdminPhoto[];
  brandName: string;
  categoryName: string;
}
export interface ProductReferences {
  brands: { id: string; name: string }[];
  categories: { id: string; name: string }[];
}
export type AdminProductListItem = Pick<
  AdminProduct,
  | "id"
  | "slug"
  | "name"
  | "price"
  | "availability"
  | "brandName"
  | "categoryName"
  | "photos"
>;
export interface ProductMutationData {
  id: string;
  slug: string;
  cleanupFailed: string[];
}
export type ProductActionResult<T = ProductMutationData> =
  | { success: true; data: T }
  | {
      success: false;
      error: {
        message: string;
        fields?: Record<string, string>;
        cleanupFailed?: string[];
        discardedPaths?: string[];
      };
    };

export function productFieldErrors(error: z.ZodError): Record<string, string> {
  const fields = Object.fromEntries(
    error.issues.map((issue) => [issue.path.join("."), issue.message]),
  );
  if (error.issues.some((issue) => issue.path[0] === "photos"))
    fields.photos ??=
      "Проверьте список фото: допустимы только новые загрузки и фото этого товара.";
  return fields;
}
