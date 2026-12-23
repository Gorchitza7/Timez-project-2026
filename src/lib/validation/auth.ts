import { z } from "zod";

export const adminLoginSchema = z.string().trim().min(1).max(128);
export const adminPasswordSchema = z
  .string()
  .min(1)
  .max(72)
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Пароль должен занимать не более 72 байт UTF-8.",
  );
export const adminCredentialsSchema = z.object({
  login: adminLoginSchema,
  password: adminPasswordSchema,
});
export const newAdminPasswordSchema = adminPasswordSchema.refine(
  (value) => Array.from(value).length >= 12,
  "Используйте пароль длиной от 12 символов, не более 72 байт UTF-8.",
);
export const adminSessionSchema = z.object({
  adminId: z.string().min(1).max(128),
  sessionVersion: z.int().nonnegative(),
});
export type AdminSession = z.infer<typeof adminSessionSchema>;
export type LoginState = {
  success: false;
  error: { code: "INVALID_CREDENTIALS" | "UNAVAILABLE"; message: string };
} | null;

export const INVALID_LOGIN_MESSAGE = "Неверный логин или пароль";
