import { createHash } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  readFile,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { collectTestHashes, verifyTests } from "../../scripts/verify-tests.mjs";

let root: string;
const files = {
  "tests/unit/example.test.ts": "fixture test\n",
  "scripts/verify-tests.mjs": "fixture verifier\n",
  "scripts/lock-tests.mjs": "fixture owner tool\n",
  "vitest.config.ts": "fixture config\n",
};
const scripts = {
  test: "verify && run",
  "test:unit": "verify && unit",
  "test:integration": "verify && integration",
  "test:component": "verify && component",
  "tests:verify": "verify",
  "tests:lock": "owner",
};
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "timez-integrity-"));
  for (const directory of ["tests/unit", "scripts"])
    await mkdir(join(root, directory), { recursive: true });
  for (const [path, content] of Object.entries(files))
    await writeFile(join(root, path), content);
  await writeFile(join(root, "package.json"), JSON.stringify({ scripts }));
  // Independent fixture manifest: never invoke the owner-only lock script.
  const hashes = Object.fromEntries(
    Object.entries(files).map(([path, content]) => [path, sha(content)]),
  );
  hashes["package.json#test-scripts"] = sha(
    JSON.stringify(
      Object.fromEntries(
        Object.entries(scripts).sort(([a], [b]) =>
          a < b ? -1 : a > b ? 1 : 0,
        ),
      ),
    ),
  );
  await writeFile(
    join(root, "tests/.lock"),
    JSON.stringify({ version: 1, files: hashes }),
  );
});
afterEach(async () => {
  // Only the temporary fixture created by this test is removed.
  await rm(root, { recursive: true, force: true });
});

it("подтверждает независимый манифест и не включает сам lock", async () => {
  await expect(verifyTests(root)).resolves.toBe(5);
  expect(await collectTestHashes(root)).not.toHaveProperty("tests/.lock");
});
it("обнаруживает одновременно изменённый, удалённый и добавленный файл", async () => {
  await writeFile(join(root, "vitest.config.ts"), "changed");
  await rename(
    join(root, "tests/unit/example.test.ts"),
    join(root, "outside.txt"),
  );
  await writeFile(join(root, "tests/new.test.ts"), "added");
  await expect(verifyTests(root)).rejects.toThrow(
    /Добавлены:[\s\S]*tests\/new.test.ts[\s\S]*Удалены:[\s\S]*tests\/unit\/example.test.ts[\s\S]*Изменены:[\s\S]*vitest.config.ts/,
  );
});
it.each([
  "scripts/verify-tests.mjs",
  "scripts/lock-tests.mjs",
  "vitest.config.ts",
])("контролирует механизм %s", async (path) => {
  await writeFile(join(root, path), "modified");
  await expect(verifyTests(root)).rejects.toThrow(path);
});
it("обнаруживает удаление обязательного механизма", async () => {
  await rename(
    join(root, "scripts/verify-tests.mjs"),
    join(root, "outside.mjs"),
  );
  await expect(verifyTests(root)).rejects.toThrow(
    "Удалён обязательный файл: scripts/verify-tests.mjs",
  );
});
it("завершается ошибкой без lock и не создаёт его", async () => {
  await rename(join(root, "tests/.lock"), join(root, "outside.lock"));
  await expect(verifyTests(root)).rejects.toThrow("Нет tests/.lock");
  await expect(readFile(join(root, "tests/.lock"))).rejects.toMatchObject({
    code: "ENOENT",
  });
});
it.each([
  "{broken",
  "null",
  '{"version":2,"files":{}}',
  '{"version":1,"files":{"../secret":"bad"}}',
])("отклоняет повреждённый lock %#", async (content) => {
  await writeFile(join(root, "tests/.lock"), content);
  await expect(verifyTests(root)).rejects.toThrow();
});
it("обнаруживает добавление будущих E2E-файлов и скрытых файлов", async () => {
  await mkdir(join(root, "e2e"));
  await writeFile(join(root, "e2e/future.spec.ts"), "fixture");
  await writeFile(join(root, "tests/.hidden"), "fixture");
  await expect(verifyTests(root)).rejects.toThrow(
    /tests\/\.hidden|e2e\/future.spec.ts/,
  );
  const hashes = await collectTestHashes(root);
  expect(Object.keys(hashes)).toEqual(
    expect.arrayContaining(["e2e/future.spec.ts", "tests/.hidden"]),
  );
});
it.each([
  "test",
  "test:unit",
  "tests:verify",
  "tests:lock",
  "pretest",
  "posttest:unit",
  "pretests:verify",
  "test:new",
])("обнаруживает изменение/добавление команды %s", async (name) => {
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ scripts: { ...scripts, [name]: "tampered" } }),
  );
  await expect(verifyTests(root)).rejects.toThrow("package.json#test-scripts");
});
it("обнаруживает удаление обязательной команды", async () => {
  const { test: omitted, ...remaining } = scripts;
  expect(omitted).toBeDefined();
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ scripts: remaining }),
  );
  await expect(verifyTests(root)).rejects.toThrow(
    "Отсутствует тестовая команда package.json: test",
  );
});
it("не мешает изменениям зависимостей, обычных команд и форматированию package.json", async () => {
  await writeFile(
    join(root, "package.json"),
    JSON.stringify(
      {
        dependencies: { example: "1.0.0" },
        scripts: {
          build: "build",
          ...Object.fromEntries(Object.entries(scripts).reverse()),
        },
      },
      null,
      4,
    ),
  );
  await expect(verifyTests(root)).resolves.toBe(5);
});
it("отклоняет симлинк в тестах", async () => {
  await symlink(join(root, "vitest.config.ts"), join(root, "tests/link.ts"));
  await expect(verifyTests(root)).rejects.toThrow("Символическая ссылка");
});
