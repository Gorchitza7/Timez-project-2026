import { z } from "zod";
import { shopImagePathSchema } from "./storage";
import type { ShopInfo } from "./shop-info";

const text = (max: number) =>
  z.string().trim().max(max, `Не более ${max} символов.`);
const link = z.union([
  z.literal(""),
  z.url({ protocol: /^https?$/ }).max(2000),
]);
export const seedShopImagePathSchema = z
  .string()
  .regex(/^\/images\/[a-zA-Z0-9_/-]+\.(?:jpg|jpeg|png|webp)$(?![\s\S])/)
  .refine((value) => !value.split("/").includes(".."));
export const shopPhotoSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("new"), path: shopImagePathSchema }),
  z.strictObject({
    kind: z.literal("existing"),
    path: z.union([shopImagePathSchema, seedShopImagePathSchema]),
  }),
]);
export const adminShopSchema = z.strictObject({
  title: text(200).min(1, "Введите заголовок."),
  text: text(20_000),
  contacts: z.strictObject({
    phone: text(40).refine(
      (value) => !value || /^\+?[\d\s().-]{5,40}$/.test(value),
      "Введите корректный телефон.",
    ),
    email: z.union([z.literal(""), z.email().max(254)]),
    address: text(500),
    workingHours: text(500),
    telegram: link,
    instagram: link,
  }),
  images: z
    .array(shopPhotoSchema)
    .max(20, "Не более 20 изображений.")
    .refine(
      (images) =>
        new Set(images.map((image) => image.path)).size === images.length,
      "Изображения не должны повторяться.",
    ),
});
export type AdminShopInput = z.infer<typeof adminShopSchema>;
export type ShopPhoto = z.infer<typeof shopPhotoSchema>;
export interface ManagedShopInfo extends Omit<ShopInfo, "images"> {
  images: { path: string; url: string }[];
}
export type ShopActionResult =
  | { success: true; data: { cleanupFailed: string[] } }
  | {
      success: false;
      error: {
        message: string;
        fields?: Record<string, string>;
        cleanupFailed?: string[];
        discardedPaths?: string[];
      };
    };
export function shopFieldErrors(error: z.ZodError) {
  const fields = Object.fromEntries(
    error.issues.map((issue) => [issue.path.join("."), issue.message]),
  );
  if (error.issues.some((issue) => issue.path[0] === "images"))
    fields.images ??= "Проверьте изображения.";
  return fields;
}
