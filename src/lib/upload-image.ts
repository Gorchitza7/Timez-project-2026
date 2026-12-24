import { IMAGE_UPLOAD_TIMEOUT_MS } from "@/lib/constants";

/** PUT по выданному сервером URL: без SDK, service key и cookie в браузере. */
export function uploadImageToSignedUrl(
  signedUrl: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", signedUrl);
    request.timeout = IMAGE_UPLOAD_TIMEOUT_MS;
    request.withCredentials = false;
    request.setRequestHeader("Content-Type", file.type);
    request.setRequestHeader("x-upsert", "false");
    request.setRequestHeader("Cache-Control", "max-age=3600");
    const fail = () =>
      reject(
        new Error("Не удалось загрузить изображение. Попробуйте ещё раз."),
      );
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = fail;
    request.ontimeout = fail;
    request.onabort = fail;
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else fail();
    };
    request.send(file);
  });
}
