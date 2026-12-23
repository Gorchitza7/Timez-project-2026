import { test as base, expect } from "@playwright/test";
import { cleanupTestAdmin, prepareTestAdmin } from "./admin";

export const test = base.extend<{
  admin: Awaited<ReturnType<typeof prepareTestAdmin>>;
}>({
  admin: async ({ baseURL }, runTest, testInfo) => {
    if (baseURL !== "http://127.0.0.1:3100")
      throw new Error(
        "E2E: администратор разрешён только для отдельного локального сервера.",
      );
    const admin = await prepareTestAdmin(testInfo.config);
    try {
      await runTest(admin);
    } finally {
      await cleanupTestAdmin(admin.runId, admin.fixtureId);
    }
  },
});
export { expect };
