import { expect, it, vi } from "vitest";

vi.mock("dotenv", () => ({
  config: vi.fn(() => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:synthetic-token");
    vi.stubEnv("TELEGRAM_CHAT_ID", "-123");
  }),
}));

it("конфиг отключает Telegram после dotenv и явно передаёт пустые значения новому серверу", async () => {
  vi.stubEnv("TIMEZ_E2E_RUN_ID", "12345678-1234-4123-8123-123456789abc");
  const { default: config } = await import("../../playwright.config");
  expect(config.webServer).toMatchObject({
    reuseExistingServer: false,
    env: { TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "" },
  });
  expect(process.env.TELEGRAM_BOT_TOKEN).toBe("");
  expect(process.env.TELEGRAM_CHAT_ID).toBe("");
});
