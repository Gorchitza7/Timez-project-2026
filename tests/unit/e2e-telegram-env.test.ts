import { expect, it, vi } from "vitest";
import { populate } from "dotenv";
import { processEnv } from "@next/env";

it("dotenv и Next.js сохраняют явно пустые Telegram-переменные при загрузке env", () => {
  const target = { TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "" };
  const synthetic = {
    TELEGRAM_BOT_TOKEN: "123:synthetic-token",
    TELEGRAM_CHAT_ID: "-123",
  };
  populate(target, synthetic);
  expect(target).toEqual({ TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "" });

  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
  vi.stubEnv("TELEGRAM_CHAT_ID", "");
  vi.stubEnv("__NEXT_PROCESSED_ENV", "");
  // processEnv разбирает переданный текст: файлы с секретами не открываются.
  processEnv(
    [
      {
        path: "synthetic-environment",
        contents:
          "TELEGRAM_BOT_TOKEN=123:synthetic-token\nTELEGRAM_CHAT_ID=-123",
        env: {},
      },
    ],
    undefined,
    undefined,
    true,
  );
  expect(process.env.TELEGRAM_BOT_TOKEN).toBe("");
  expect(process.env.TELEGRAM_CHAT_ID).toBe("");
});
