import { z } from "zod";

export const shopInfoSchema = z.strictObject({
  title: z.string(),
  text: z.string(),
  images: z.array(z.string().min(1)),
  contacts: z.strictObject({
    phone: z.string(),
    email: z.union([z.literal(""), z.email()]),
    address: z.string(),
    workingHours: z.string(),
    telegram: z.union([z.literal(""), z.url()]),
    instagram: z.union([z.literal(""), z.url()]),
  }),
});

export type ShopInfo = z.infer<typeof shopInfoSchema>;
