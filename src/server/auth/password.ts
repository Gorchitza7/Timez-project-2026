import "server-only";
import { compare, hash } from "bcryptjs";
import { ADMIN_BCRYPT_ROUNDS } from "@/lib/constants";
import { adminPasswordSchema } from "@/lib/validation/auth";

// Фиктивный bcrypt-хеш того же cost, что и пароль администратора.
// Это не учётная запись и не значение, допускающее вход.
export const DUMMY_PASSWORD_HASH =
  "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

export async function hashPassword(password: string): Promise<string> {
  return hash(adminPasswordSchema.parse(password), ADMIN_BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return compare(adminPasswordSchema.parse(password), passwordHash);
}
