import { test as setup } from "@playwright/test";
import { prepareScenario8 } from "./support/database";

setup("Подготовка минимальных данных сценария 8", async () => {
  await prepareScenario8();
});
