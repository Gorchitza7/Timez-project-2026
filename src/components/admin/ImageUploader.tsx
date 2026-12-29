"use client";

import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Toast } from "@/components/ui/Toast";
import { uploadImageToSignedUrl } from "@/lib/upload-image";
import {
  imageErrorMessages,
  imageUploadSchema,
  type ImageActionResult,
  type ImageUploadInput,
  type SignedImageUpload,
  type VerifiedImage,
} from "@/lib/validation/storage";

interface ImageUploaderProps {
  label?: string;
  disabled?: boolean;
  onUploaded?: (image: VerifiedImage) => void;
  onBusyChange?: (busy: boolean) => void;
  createUploadAction: (
    input: ImageUploadInput,
  ) => Promise<ImageActionResult<SignedImageUpload>>;
  verifyUploadAction: (
    path: string,
  ) => Promise<ImageActionResult<VerifiedImage>>;
  deleteAction: (path: string) => Promise<ImageActionResult<null>>;
}

export function ImageUploader({
  createUploadAction,
  verifyUploadAction,
  deleteAction,
  label = "Фото товара",
  disabled = false,
  onUploaded,
  onBusyChange,
}: ImageUploaderProps) {
  const [pending, startTransition] = useTransition();
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState("");
  const [image, setImage] = useState<{ path: string; url?: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    onBusyChange?.(pending || image !== null);
  }, [pending, image, onBusyChange]);

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || image || disabled) return;
    const file = new FormData(event.currentTarget).get("image");
    const parsed =
      file instanceof File
        ? imageUploadSchema.safeParse({ size: file.size, mimeType: file.type })
        : null;
    if (!(file instanceof File) || !parsed?.success) {
      setError(imageErrorMessages.INVALID_FILE);
      return;
    }
    setError("");
    setProgress(0);
    startTransition(async () => {
      try {
        setPhase("Подготавливаем загрузку…");
        const signed = await createUploadAction(parsed.data);
        if (!signed.success) {
          setError(signed.error.message);
          return;
        }
        // Сохраняем путь и при обрыве сети: файл мог успеть попасть в Storage.
        setImage({ path: signed.data.path });
        setPhase("Загружаем изображение…");
        await uploadImageToSignedUrl(signed.data.signedUrl, file, setProgress);
        setPhase("Проверяем изображение…");
        const verified = await verifyUploadAction(signed.data.path);
        if (!verified.success) {
          setError(verified.error.message);
          if (verified.error.code !== "CLEANUP_FAILED") setImage(null);
          return;
        }
        if (onUploaded) {
          onUploaded(verified.data);
          setImage(null);
        } else setImage(verified.data);
        setToast("Изображение загружено и проверено.");
        if (fileInput.current) fileInput.current.value = "";
      } catch {
        setError(
          "Не удалось завершить загрузку. Удалите незавершённый файл и повторите попытку.",
        );
      } finally {
        setPhase("");
      }
    });
  }

  function remove() {
    if (!image || pending) return;
    startTransition(async () => {
      try {
        const result = await deleteAction(image.path);
        if (!result.success) {
          setError(result.error.message);
          return;
        }
        setImage(null);
        setError("");
        setToast("Изображение удалено.");
      } catch {
        setError(imageErrorMessages.STORAGE_UNAVAILABLE);
      } finally {
        setConfirmDelete(false);
      }
    });
  }

  return (
    <section
      aria-label="Загрузка изображения"
      className="grid max-w-xl gap-6 border border-noir/10 bg-white p-6"
    >
      <form onSubmit={upload} className="grid gap-4">
        <div className="border border-dashed border-noir/25 p-4">
          <Input
            ref={fileInput}
            id="product-image"
            name="image"
            type="file"
            label={label}
            accept="image/jpeg,image/png,image/webp"
            hint="JPG, PNG, WebP, до 5 МБ"
            disabled={disabled || pending || image !== null}
            required
          />
        </div>
        <Button
          type="submit"
          disabled={disabled || image !== null}
          loading={pending && !confirmDelete}
          loadingLabel={phase || "Загружаем…"}
        >
          Загрузить изображение
        </Button>
      </form>
      {phase ? (
        <div role="status" className="grid gap-2 text-xs text-noir/70">
          <p>
            {phase} {progress}%
          </p>
          <progress
            aria-label="Загрузка изображения"
            value={progress}
            max={100}
            className="h-1 w-full accent-gold"
          />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {image ? (
        <div className="grid justify-items-start gap-4">
          {image.url ? (
            <Image
              src={image.url}
              alt="Загруженное фото товара"
              width={96}
              height={96}
              className="h-24 w-24 object-contain"
            />
          ) : (
            <p className="text-sm text-noir/70">Незавершённая загрузка</p>
          )}
          <Button
            variant="destructive"
            size="s"
            disabled={pending}
            onClick={() => setConfirmDelete(true)}
          >
            Удалить
          </Button>
        </div>
      ) : null}
      <Modal
        open={confirmDelete}
        onClose={() => {
          if (!pending) setConfirmDelete(false);
        }}
        title="Удалить изображение?"
        footer={
          <>
            <Button
              variant="dark"
              size="s"
              disabled={pending}
              onClick={() => setConfirmDelete(false)}
            >
              Отмена
            </Button>
            <Button
              variant="destructive"
              size="s"
              loading={pending}
              loadingLabel="Удаляем…"
              onClick={remove}
            >
              Удалить
            </Button>
          </>
        }
      >
        <p className="text-sm text-noir/70">Загруженный файл будет удалён.</p>
      </Modal>
      <Toast open={toast !== ""} message={toast} onClose={() => setToast("")} />
    </section>
  );
}
