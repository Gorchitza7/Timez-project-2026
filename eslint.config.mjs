import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const prismaImports = {
  group: ["@prisma/*", "**/generated/prisma", "**/generated/prisma/**"],
  message: "Доступ к Prisma разрешён только в src/server.",
};

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  prettier,
  {
    files: ["src/components/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            prismaImports,
            {
              group: [
                "@/server",
                "@/server/**",
                "**/server",
                "**/server/**",
                "@/actions",
                "@/actions/**",
                "**/actions",
                "**/actions/**",
              ],
              message: "Компоненты не импортируют server и actions.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/app/**/*.{js,jsx,ts,tsx}", "src/actions/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [prismaImports] }],
    },
  },
  globalIgnores([
    "src/server/generated/prisma/**",
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
