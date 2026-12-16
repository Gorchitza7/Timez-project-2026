import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
);
const mechanismFiles = [
  "scripts/verify-tests.mjs",
  "scripts/lock-tests.mjs",
  "vitest.config.ts",
];
const playwrightConfig = "playwright.config.ts";
const requiredCommands = [
  "test",
  "test:unit",
  "test:integration",
  "test:component",
  "tests:verify",
  "tests:lock",
];
const commandKey = "package.json#test-scripts";
const hash = (value) => createHash("sha256").update(value).digest("hex");

async function statOrMissing(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** Build a deterministic inventory. No files are written by this module. */
export async function collectTestHashes(root = projectRoot) {
  const entries = [];
  async function visit(relative) {
    if (relative === "tests/.lock") return;
    const path = join(root, relative);
    const stat = await lstat(path);
    if (stat.isSymbolicLink())
      throw new Error(`Символическая ссылка в защищённых файлах: ${relative}`);
    if (stat.isDirectory()) {
      for (const name of (await readdir(path)).sort())
        await visit(`${relative}/${name}`);
    } else if (stat.isFile()) {
      entries.push([relative, hash(await readFile(path))]);
    } else {
      throw new Error(`Неподдерживаемый тип защищённого файла: ${relative}`);
    }
  }
  for (const directory of ["tests", "e2e"]) {
    if (await statOrMissing(join(root, directory))) await visit(directory);
    else if (directory === "tests")
      throw new Error("Отсутствует каталог tests/");
  }
  for (const file of mechanismFiles) {
    if (!(await statOrMissing(join(root, file))))
      throw new Error(`Удалён обязательный файл: ${file}`);
    await visit(file);
  }
  const packagePath = join(root, "package.json");
  if ((await lstat(packagePath)).isSymbolicLink())
    throw new Error("package.json не должен быть символической ссылкой");
  const { scripts } = JSON.parse(await readFile(packagePath, "utf8"));
  for (const name of requiredCommands) {
    if (typeof scripts?.[name] !== "string")
      throw new Error(`Отсутствует тестовая команда package.json: ${name}`);
  }
  // Legacy projects/fixtures without E2E remain valid. Once configured, both
  // the config and test:e2e are inventoried; the manifest detects removal too.
  const configStat = await statOrMissing(join(root, playwrightConfig));
  if (Object.hasOwn(scripts, "test:e2e") && !configStat)
    throw new Error(`Удалён обязательный файл: ${playwrightConfig}`);
  if (configStat) {
    if (!configStat.isFile() || configStat.isSymbolicLink())
      throw new Error(`${playwrightConfig} должен быть обычным файлом`);
    await visit(playwrightConfig);
  }
  const commands = Object.fromEntries(
    Object.entries(scripts)
      .filter(([name]) => /^(?:pre|post)?(?:test(?::.*)?|tests:.*)$/.test(name))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  entries.push([commandKey, hash(JSON.stringify(commands))]);
  return Object.fromEntries(
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

function parseLock(raw) {
  const lock = JSON.parse(raw);
  if (
    !lock ||
    lock.version !== 1 ||
    !lock.files ||
    typeof lock.files !== "object" ||
    Array.isArray(lock.files) ||
    Object.keys(lock).some((key) => !["version", "files"].includes(key))
  ) {
    throw new Error("Некорректный формат tests/.lock");
  }
  for (const [path, digest] of Object.entries(lock.files)) {
    const validPath =
      path === commandKey ||
      mechanismFiles.includes(path) ||
      path === playwrightConfig ||
      /^(tests|e2e)\/.+/.test(path);
    if (
      !validPath ||
      path === "tests/.lock" ||
      path.includes("\\") ||
      path.split("/").some((part) => ["", ".", ".."].includes(part)) ||
      typeof digest !== "string" ||
      !/^[a-f0-9]{64}$/.test(digest)
    ) {
      throw new Error(`Некорректная запись tests/.lock: ${path}`);
    }
  }
  return lock.files;
}

export async function verifyTests(root = projectRoot) {
  const lockPath = join(root, "tests/.lock");
  const stat = await statOrMissing(lockPath);
  if (!stat)
    throw new Error(
      "Нет tests/.lock. Владелец должен проверить тесты и самостоятельно выполнить npm run tests:lock. Агент lock не создаёт.",
    );
  if (!stat.isFile() || stat.isSymbolicLink())
    throw new Error("tests/.lock должен быть обычным файлом");
  const expected = parseLock(await readFile(lockPath, "utf8"));
  const actual = await collectTestHashes(root);
  const added = Object.keys(actual).filter(
    (path) => !Object.hasOwn(expected, path),
  );
  const removed = Object.keys(expected).filter(
    (path) => !Object.hasOwn(actual, path),
  );
  const changed = Object.keys(actual).filter(
    (path) => Object.hasOwn(expected, path) && actual[path] !== expected[path],
  );
  const lines = [
    ["Добавлены", added],
    ["Удалены", removed],
    ["Изменены", changed],
  ]
    .filter(([, paths]) => paths.length > 0)
    .map(
      ([label, paths]) =>
        `${label}:\n${paths
          .sort()
          .map((path) => `  ${path}`)
          .join("\n")}`,
    );
  if (lines.length)
    throw new Error(
      `Нарушена целостность тестов.\n${lines.join("\n")}\nНе обновляйте lock автоматически; передайте расхождения владельцу.`,
    );
  return Object.keys(actual).length;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const count = await verifyTests();
    console.log(`Целостность тестов подтверждена: ${count} записей.`);
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Ошибка проверки тестов",
    );
    process.exitCode = 1;
  }
}
