"use client";
import Image from "next/image";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Toast } from "@/components/ui/Toast";
import { ImageUploader } from "./ImageUploader";
import {
  adminShopSchema,
  shopFieldErrors,
  type ManagedShopInfo,
  type ShopActionResult,
  type ShopPhoto,
} from "@/lib/validation/admin-shop";
import type {
  ImageActionResult,
  ImageUploadInput,
  SignedImageUpload,
  VerifiedImage,
} from "@/lib/validation/storage";
const contactFields = [
  ["phone", "Телефон", "tel"],
  ["email", "Email", "email"],
  ["address", "Адрес", "text"],
  ["workingHours", "Часы работы", "text"],
  ["telegram", "Telegram", "url"],
  ["instagram", "Instagram", "url"],
] as const;
type Photo = ShopPhoto & { url: string };
interface Props {
  info: ManagedShopInfo;
  saveAction: (input: unknown) => Promise<ShopActionResult>;
  cancelAction: (input: unknown) => Promise<ShopActionResult>;
  createUploadAction: (
    input: ImageUploadInput,
  ) => Promise<ImageActionResult<SignedImageUpload>>;
  verifyUploadAction: (
    path: string,
  ) => Promise<ImageActionResult<VerifiedImage>>;
  deleteImageAction: (path: string) => Promise<ImageActionResult<null>>;
}
export function ShopInfoForm({
  info,
  saveAction,
  cancelAction,
  createUploadAction,
  verifyUploadAction,
  deleteImageAction,
}: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState({
    title: info.title,
    text: info.text,
    contacts: info.contacts,
  });
  const [images, setImages] = useState<Photo[]>(
    info.images.map((image) => ({ ...image, kind: "existing" })),
  );
  const [pending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [cleanup, setCleanup] = useState<string[]>([]);
  const [uncertain, setUncertain] = useState(false);
  const busy = pending || uploading || uncertain;
  async function retryCleanup() {
    const result = await cancelAction(cleanup);
    if (!result.success) {
      setError(result.error.message);
      return false;
    }
    setCleanup(result.data.cleanupFailed);
    if (result.data.cleanupFailed.length) {
      setError("Не удалось удалить часть файлов. Повторите очистку.");
      return false;
    }
    return true;
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || cleanup.length) return;
    const input = {
      ...draft,
      images: images.map(({ kind, path }) => ({ kind, path })),
    };
    const parsed = adminShopSchema.safeParse(input);
    setError("");
    setFields({});
    if (!parsed.success) {
      setFields(shopFieldErrors(parsed.error));
      return;
    }
    startTransition(async () => {
      try {
        const result = await saveAction(parsed.data);
        if (!result.success) {
          setError(result.error.message);
          setFields(result.error.fields ?? {});
          // Сервер компенсировал новые загрузки; повторно их не отправляем.
          const failed = result.error.cleanupFailed ?? [];
          const discarded = result.error.discardedPaths ?? [];
          setCleanup(failed);
          setImages((current) =>
            current.filter(
              (image) =>
                !failed.includes(image.path) && !discarded.includes(image.path),
            ),
          );
          return;
        }
        setImages((current) =>
          current.map((image) => ({ ...image, kind: "existing" })),
        );
        setCleanup(result.data.cleanupFailed);
        setToast("Информация о магазине сохранена.");
        if (result.data.cleanupFailed.length)
          setError(
            "Данные сохранены, но часть старых файлов не удалена. Повторите очистку.",
          );
        router.refresh();
      } catch {
        setUncertain(true);
        setError(
          "Ответ не получен: сохранение могло завершиться. Перезагрузите страницу перед дальнейшими изменениями.",
        );
      }
    });
  }
  function remove(image: Photo) {
    if (busy) return;
    if (image.kind === "existing") {
      setImages((current) =>
        current.filter((value) => value.path !== image.path),
      );
      return;
    }
    startTransition(async () => {
      try {
        const result = await deleteImageAction(image.path);
        if (!result.success) {
          setError(result.error.message);
          return;
        }
        setImages((current) =>
          current.filter((value) => value.path !== image.path),
        );
      } catch {
        setError("Не удалось удалить загрузку. Попробуйте ещё раз.");
      }
    });
  }
  function cancel() {
    if (busy) return;
    startTransition(async () => {
      try {
        const paths = [
          ...new Set([
            ...cleanup,
            ...images
              .filter((image) => image.kind === "new")
              .map((image) => image.path),
          ]),
        ];
        const result = await cancelAction(paths);
        if (!result.success) {
          setError(result.error.message);
          return;
        }
        setCleanup(result.data.cleanupFailed);
        setImages((current) =>
          current.filter((image) => image.kind === "existing"),
        );
        if (result.data.cleanupFailed.length) {
          setError("Не удалось удалить часть новых файлов. Повторите очистку.");
          return;
        }
        router.push("/manage-store/orders");
      } catch {
        setError("Не удалось отменить изменения. Попробуйте ещё раз.");
      }
    });
  }
  return (
    <>
      <h1 className="mb-8 font-serif text-3xl">О магазине</h1>
      {error ? (
        <p role="alert" className="mb-6 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {uncertain ? (
        <a
          href="/manage-store/about"
          className="mb-6 inline-flex min-h-11 items-center underline"
        >
          Перезагрузить страницу
        </a>
      ) : null}
      {cleanup.length ? (
        <Button
          variant="outline-light"
          size="s"
          disabled={busy}
          onClick={() =>
            startTransition(async () => {
              try {
                if (await retryCleanup()) setError("");
              } catch {
                setError("Не удалось очистить файлы. Попробуйте ещё раз.");
              }
            })
          }
        >
          Повторить очистку файлов
        </Button>
      ) : null}
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <form
          id="shop-info-form"
          onSubmit={save}
          noValidate
          className="grid min-w-0 gap-6 border border-noir/10 bg-white p-6"
        >
          <Input
            id="shop-title"
            label="Заголовок"
            value={draft.title}
            maxLength={200}
            required
            disabled={busy}
            error={fields.title}
            onChange={(event) =>
              setDraft({ ...draft, title: event.target.value })
            }
          />
          <Textarea
            id="shop-text"
            label="Текст"
            rows={10}
            maxLength={20000}
            value={draft.text}
            disabled={busy}
            error={fields.text}
            onChange={(event) =>
              setDraft({ ...draft, text: event.target.value })
            }
          />
          <fieldset className="grid min-w-0 gap-5">
            <legend className="mb-5 font-serif text-xl">Контакты</legend>
            {contactFields.map(([name, label, type]) => (
              <Input
                key={name}
                id={`shop-${name}`}
                label={label}
                type={type}
                value={draft.contacts[name]}
                disabled={busy}
                error={fields[`contacts.${name}`]}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    contacts: { ...draft.contacts, [name]: event.target.value },
                  })
                }
              />
            ))}
          </fieldset>
        </form>
        <section
          aria-labelledby="shop-images-title"
          className="grid min-w-0 gap-6"
        >
          <h2 id="shop-images-title" className="font-serif text-xl">
            Изображения
          </h2>
          <ImageUploader
            label="Фото магазина"
            createUploadAction={createUploadAction}
            verifyUploadAction={verifyUploadAction}
            deleteAction={deleteImageAction}
            disabled={
              pending || uncertain || cleanup.length > 0 || images.length >= 20
            }
            onBusyChange={setUploading}
            onUploaded={(image) =>
              setImages((current) => [...current, { ...image, kind: "new" }])
            }
          />
          {fields.images ? (
            <p role="alert" className="text-sm text-danger">
              {fields.images}
            </p>
          ) : null}
          <p className="text-sm text-noir/70">
            Первое изображение используется в баннере страницы «О нас». Не более
            20 изображений.
          </p>
          {images.length ? (
            <ul className="grid gap-4 sm:grid-cols-2">
              {images.map((image, index) => (
                <li
                  key={image.path}
                  className="min-w-0 border border-noir/10 bg-white p-4"
                >
                  <Image
                    src={image.url}
                    alt={`Изображение магазина ${index + 1}`}
                    width={96}
                    height={96}
                    className="h-24 w-24 object-contain"
                  />
                  {index === 0 ? (
                    <p className="mt-2 text-xs text-emerald">Главное</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-3">
                    {index > 0 ? (
                      <button
                        type="button"
                        disabled={busy}
                        className="min-h-11 text-sm underline"
                        onClick={() =>
                          setImages((current) => [
                            image,
                            ...current.filter(
                              (value) => value.path !== image.path,
                            ),
                          ])
                        }
                      >
                        Сделать главным
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      className="min-h-11 text-sm text-danger underline"
                      onClick={() => remove(image)}
                    >
                      Удалить
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-noir/70">Изображений пока нет.</p>
          )}
        </section>
      </div>
      <div className="mt-8 flex flex-wrap gap-4">
        <Button
          form="shop-info-form"
          type="submit"
          loading={pending}
          loadingLabel="Сохраняем…"
          disabled={busy || cleanup.length > 0}
        >
          Сохранить
        </Button>
        <Button
          variant="outline-light"
          type="button"
          disabled={busy}
          onClick={cancel}
        >
          Отмена
        </Button>
      </div>
      <Toast open={!!toast} message={toast} onClose={() => setToast("")} />
    </>
  );
}
