import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { seedConnectionString, withSeedClient } from "../prisma/seed";
import {
  adminLoginSchema,
  newAdminPasswordSchema,
} from "../src/lib/validation/auth";
import { setAdminPassword } from "../src/server/auth/set-password";
import { readHiddenPassword } from "./admin-password-input";

export async function main() {
  if (process.argv.length !== 2)
    throw new Error("Аргументы запрещены: ввод выполняется в терминале.");
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error("Нужен интерактивный терминал.");
  const connection = seedConnectionString("create", {
    DIRECT_URL: process.env.DIRECT_URL,
  });
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  let login: string;
  try {
    login = adminLoginSchema.parse(
      await terminal.question("Логин администратора: "),
    );
  } finally {
    terminal.close();
  }
  let password = await readHiddenPassword(
    "Новый пароль (от 12 символов, до 72 байт UTF-8): ",
  );
  let confirmation = "";
  try {
    if (!newAdminPasswordSchema.safeParse(password).success)
      throw new Error("Недопустимая длина пароля.");
    confirmation = await readHiddenPassword("Повторите пароль: ");
    if (password !== confirmation) throw new Error("Пароли не совпадают.");
    await withSeedClient(connection, (db) =>
      setAdminPassword(db, login, password),
    );
    process.stdout.write(
      "Пароль сохранён. Предыдущие сессии отозваны; блокировка входа сброшена.\n",
    );
  } finally {
    password = "";
    confirmation = "";
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch(() => {
    // Ошибки драйвера/Zod могут содержать URL, логин и входные данные.
    console.error(
      "Пароль не сохранён. Проверьте ввод, подключение и применение миграций.",
    );
    process.exitCode = 1;
  });
}
