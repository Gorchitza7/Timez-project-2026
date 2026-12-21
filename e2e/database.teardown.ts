import { test as teardown } from "@playwright/test";
import { cleanupScenario8 } from "./support/database";

teardown("Очистка только данных текущего запуска сценария 8", async () => {
  await cleanupScenario8();
});
