import { vi } from "vitest";

export const imagePath = "products/00000000-0000-4000-8000-000000000001.png";
export const storageOrigin = "https://storage.example.test";
export const storageSecret = "sb_secret_synthetic-tests-only";
export const pngBytes = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  ),
);
// Синтетические контейнеры для проверки сигнатур, не пиксельного декодирования.
export const jpegBytes = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xe0, 0, 2, 0xff, 0xd9,
]);
export const webpBytes = Uint8Array.from(
  Buffer.from(
    "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",
    "base64",
  ),
);

type Operation = "sign" | "info" | "download" | "remove";
export const storageState = {
  bytes: pngBytes,
  metadata: {} as Record<string, unknown>,
  failures: {} as Partial<Record<Operation, "response" | "throw">>,
  removed: [] as string[],
  calls: [] as { operation: Operation; url: URL; init?: RequestInit }[],
};

/** Настоящий Supabase SDK, но весь transport подменён; сеть недоступна. */
export function setupStorageMock() {
  storageState.bytes = pngBytes;
  storageState.metadata = { size: pngBytes.length, content_type: "image/png" };
  storageState.failures = {};
  storageState.removed = [];
  storageState.calls = [];
  vi.stubEnv("SUPABASE_URL", storageOrigin);
  vi.stubEnv("SUPABASE_STORAGE_BUCKET", "timez-media");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", storageSecret);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.origin !== storageOrigin)
        throw new Error("Unexpected network in Storage tests");
      const path = url.pathname;
      const operation: Operation = path.startsWith(
        "/storage/v1/object/upload/sign/",
      )
        ? "sign"
        : path.startsWith("/storage/v1/object/info/")
          ? "info"
          : init?.method === "DELETE"
            ? "remove"
            : "download";
      storageState.calls.push({ operation, url, init });
      const failure = storageState.failures[operation];
      if (failure === "throw")
        throw new Error(`private exception ${storageSecret}`);
      if (failure === "response")
        return Response.json(
          {
            message: `private error ${storageSecret}`,
            statusCode: "400",
            error: "Bad Request",
          },
          { status: 400 },
        );
      if (operation === "sign")
        return Response.json({
          url: `${path.replace("/storage/v1", "")}?token=synthetic-scoped-token`,
        });
      if (operation === "info") return Response.json(storageState.metadata);
      if (operation === "remove") {
        const body: unknown = JSON.parse(String(init?.body));
        if (
          !body ||
          typeof body !== "object" ||
          !("prefixes" in body) ||
          !Array.isArray(body.prefixes) ||
          !body.prefixes.every((value) => typeof value === "string")
        ) {
          throw new Error("Unexpected Storage remove body");
        }
        storageState.removed.push(...body.prefixes);
        return Response.json([]);
      }
      return new Response(storageState.bytes, {
        headers: { "Content-Type": "application/octet-stream" },
      });
    }),
  );
}
