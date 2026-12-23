import { defineConfig, devices } from "@playwright/test";

import { randomUUID } from "node:crypto";
import { config as loadEnvironment } from "dotenv";

// Только E2E: окружение наследуется dev server; значения не выводятся.
loadEnvironment({ quiet: true });
process.env.TIMEZ_E2E_RUN_ID ??= randomUUID();

// Всегда отключаем реальные уведомления, включая штатный npm run test:e2e.
// После dotenv очищаем окружение workers; webServer.env явно закрепляет то же для Next.js.
const disabledTelegram = { TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "" };
Object.assign(process.env, disabledTelegram);

// Публичный синтетический ключ только для изолированного E2E-сервера.
const testSessionSecret = "synthetic-e2e-session-key-for-local-tests-only";
process.env.SESSION_SECRET = testSessionSecret;

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  outputDir: "test-results",
  use: {
    baseURL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: "catalog-database.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      testMatch: ["buyer-journey.spec.ts", "pagination.spec.ts"],
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
    {
      name: "database-setup",
      testMatch: "database.setup.ts",
      dependencies: ["desktop", "mobile"],
      teardown: "database-cleanup",
    },
    {
      name: "database",
      testMatch: "catalog-database.spec.ts",
      dependencies: ["database-setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    { name: "database-cleanup", testMatch: "database.teardown.ts" },
  ],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    reuseExistingServer: false,
    env: { ...disabledTelegram, SESSION_SECRET: testSessionSecret },
    timeout: 120_000,
  },
});
