import { beforeEach, expect, it, vi } from "vitest";
import { uploadImageToSignedUrl } from "@/lib/upload-image";

class FakeUploadRequest {
  static last: FakeUploadRequest;
  constructor() {
    FakeUploadRequest.last = this;
  }
  open = vi.fn();
  setRequestHeader = vi.fn();
  send = vi.fn();
  upload = {
    onprogress: null as
      | ((event: {
          lengthComputable: boolean;
          loaded: number;
          total: number;
        }) => void)
      | null,
  };
  status = 200;
  timeout = 0;
  withCredentials = true;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
}
const signedUrl =
  "https://storage.example.test/storage/v1/object/upload/sign/timez-media/products/synthetic.png?token=scoped";
beforeEach(() => {
  vi.stubGlobal("XMLHttpRequest", FakeUploadRequest);
});

it("загружает байты напрямую PUT по подписанному URL без credentials, передаёт прогресс", async () => {
  const file = new File(["image"], "untrusted-name.jpg", { type: "image/png" });
  const progress = vi.fn();
  const done = uploadImageToSignedUrl(signedUrl, file, progress);
  const request = FakeUploadRequest.last;
  expect(request.open).toHaveBeenCalledWith("PUT", signedUrl);
  expect(request.send).toHaveBeenCalledExactlyOnceWith(file);
  expect(request.withCredentials).toBe(false);
  expect(request.setRequestHeader.mock.calls).toEqual([
    ["Content-Type", "image/png"],
    ["x-upsert", "false"],
    ["Cache-Control", "max-age=3600"],
  ]);
  request.upload.onprogress?.({
    lengthComputable: true,
    loaded: 50,
    total: 100,
  });
  expect(progress).toHaveBeenCalledWith(50);
  request.onload?.();
  await expect(done).resolves.toBeUndefined();
});
it.each(["onerror", "ontimeout", "onabort", "onload"] as const)(
  "безопасно сообщает отказ %s",
  async (event) => {
    const done = uploadImageToSignedUrl(
      signedUrl,
      new File(["x"], "x.png"),
      vi.fn(),
    );
    const assertion = expect(done).rejects.toThrow(
      "Не удалось загрузить изображение.",
    );
    FakeUploadRequest.last.status = 400;
    FakeUploadRequest.last[event]?.();
    await assertion;
  },
);
