// Owner-only CLI. Agents must never execute this file or its npm script.
import { writeFile, lstat } from "node:fs/promises";
import { join } from "node:path";
import { collectTestHashes, projectRoot } from "./verify-tests.mjs";

try {
  const path = join(projectRoot, "tests/.lock");
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink())
      throw new Error("tests/.lock должен быть обычным файлом");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const files = await collectTestHashes();
  await writeFile(
    path,
    `${JSON.stringify({ version: 1, files }, null, 2)}\n`,
    "utf8",
  );
  console.log(
    `tests/.lock обновлён: ${Object.keys(files).length} записей. Проверьте и сохраните diff в Git.`,
  );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Ошибка создания lock",
  );
  process.exitCode = 1;
}
