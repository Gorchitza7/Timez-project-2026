import { afterEach, vi } from "vitest";

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// Любой немокированный доступ к БД в Vitest запрещён.
vi.mock("@/server/db", () => ({
  getDb: () => {
    throw new Error("Unexpected database access in Vitest");
  },
}));
