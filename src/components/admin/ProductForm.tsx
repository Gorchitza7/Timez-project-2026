"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { availabilityOptions } from "./ProductsTable";
import { uploadImageToSignedUrl } from "@/lib/upload-image";
import {
  adminProductSchema,
  productFieldErrors,
  type AdminProduct,
  type AdminProductInput,
  type ProductActionResult,
  type ProductPhotoInput,
  type ProductReferences,
} from "@/lib/validation/admin-product";
import {
  imageErrorMessages,
  imageUploadSchema,
  type ImageActionResult,
  type ImageUploadInput,
  type SignedImageUpload,
  type VerifiedImage,
} from "@/lib/validation/storage";

interface FormPhoto {
  key: string;
  label?: string;
  input: ProductPhotoInput;
  url?: string;
  error?: string;
}
interface Props {
  product?: AdminProduct;
  references: ProductReferences;
  saveAction: (id: unknown, input: unknown) => Promise<ProductActionResult>;
  cancelImagesAction: (
    input: unknown,
  ) => Promise<ProductActionResult<{ cleanupFailed: string[] }>>;
  createUploadAction: (
    input: ImageUploadInput,
  ) => Promise<ImageActionResult<SignedImageUpload>>;
  verifyUploadAction: (
    path: string,
  ) => Promise<ImageActionResult<VerifiedImage>>;
}

export function ProductForm({
  product,
  references,
  saveAction,
  cancelImagesAction,
  createUploadAction,
  verifyUploadAction,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadName, setUploadName] = useState("");
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [photos, setPhotos] = useState<FormPhoto[]>(
    () =>
      product?.photos.map((photo) => ({
        key: photo.id,
        input: { kind: "existing", id: photo.id },
        url: photo.url,
      })) ?? [],
  );
  const [characteristics, setCharacteristics] = useState(() =>
    (product?.characteristics ?? []).map((row, index) => ({
      ...row,
      key: String(index),
    })),
  );
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [cleanupFailed, setCleanupFailed] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [leaveHref, setLeaveHref] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const leaveForm = useRef<HTMLFormElement | null>(null);
  const allowLogout = useRef(false);
  const busy = pending || uploading;

  // Явная навигация даёт возможность закончить очистку; закрытие вкладки не гарантирует её.
  useEffect(() => {
    if ((!dirty || saved) && !cleanupFailed.length) return;
    function unload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    function navigate(event: MouseEvent) {
      const anchor =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (
        !anchor ||
        anchor.target === "_blank" ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      )
        return;
      const target = new URL(anchor.href, window.location.href);
      if (
        target.origin !== window.location.origin ||
        target.href === window.location.href
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      leaveForm.current = null;
      setLeaveHref(target.pathname + target.search + target.hash);
    }
    function logout(event: SubmitEvent) {
      if (
        allowLogout.current ||
        event.target === formRef.current ||
        !(event.target instanceof HTMLFormElement)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      leaveForm.current = event.target;
      setLeaveHref("/manage-store");
    }
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    document.addEventListener("submit", logout, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", navigate, true);
      document.removeEventListener("submit", logout, true);
    };
  }, [dirty, saved, cleanupFailed.length]);

  async function clean(paths: string[]) {
    if (!paths.length) return [];
    const result = await cancelImagesAction([...new Set(paths)]);
    if (!result.success) throw new Error(result.error.message);
    return result.data.cleanupFailed;
  }

  function cancel(href = "/manage-store/products") {
    if (busy) return;
    startTransition(async () => {
      try {
        const paths = saved
          ? []
          : photos.flatMap((photo) =>
              photo.input.kind === "new" ? [photo.input.path] : [],
            );
        const failed = await clean([...paths, ...cleanupFailed]);
        setCleanupFailed(failed);
        setPhotos((current) =>
          current.filter(
            (photo) =>
              photo.input.kind === "existing" ||
              failed.includes(photo.input.path),
          ),
        );
        if (failed.length) {
          setError("Не удалось удалить некоторые файлы. Повторите отмену.");
          return;
        }
        setDirty(false);
        setLeaveHref(null);
        if (leaveForm.current) {
          allowLogout.current = true;
          leaveForm.current.requestSubmit();
          return;
        }
        router.push(href);
        router.refresh();
      } catch {
        setError(
          "Не удалось очистить загрузки. Проверьте соединение и повторите отмену.",
        );
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || saved || uncertain) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const input = {
      name: form.get("name"),
      brandId: form.get("brandId"),
      categoryId: form.get("categoryId"),
      price: form.get("price"),
      availability: form.get("availability"),
      description: form.get("description"),
      characteristics: characteristics.map(({ name, value }) => ({
        name,
        value,
      })),
      photos: photos.map((photo) => photo.input),
    };
    const parsed = adminProductSchema.safeParse(input);
    if (!parsed.success) {
      setFields(productFieldErrors(parsed.error));
      setError("Проверьте поля формы.");
      return;
    }
    if (photos.some((photo) => !photo.url || photo.error)) {
      setFields({
        photos: "Удалите незавершённые загрузки перед сохранением.",
      });
      return;
    }
    setFields({});
    startTransition(async () => {
      try {
        const result = await saveAction(
          product?.id ?? null,
          parsed.data satisfies AdminProductInput,
        );
        if (!result.success) {
          setError(result.error.message);
          setFields(result.error.fields ?? {});
          setCleanupFailed(result.error.cleanupFailed ?? []);
          const discarded = result.error.discardedPaths ?? [];
          setPhotos((current) =>
            current
              .filter(
                (photo) =>
                  photo.input.kind === "existing" ||
                  !discarded.includes(photo.input.path),
              )
              .map((photo) =>
                photo.input.kind === "new"
                  ? {
                      ...photo,
                      url: undefined,
                      error:
                        "Сохранение отклонено. Удалите файл и загрузите заново.",
                    }
                  : photo,
              ),
          );
          return;
        }
        setSaved(true);
        setDirty(false);
        setCleanupFailed(result.data.cleanupFailed);
        if (result.data.cleanupFailed.length) {
          setError(
            "Товар сохранён. Не удалось удалить некоторые прежние файлы. Повторите очистку перед выходом.",
          );
        } else {
          router.push("/manage-store/products");
          router.refresh();
        }
      } catch {
        setUncertain(true);
        setError(
          "Ответ сервера не получен. Изменения могли сохраниться; обновите страницу перед повторной отправкой.",
        );
      }
    });
  }

  async function upload(files: File[]) {
    if (busy || saved) return;
    if (photos.length + files.length > 20) {
      setFields((current) => ({ ...current, photos: "Не более 20 фото." }));
      return;
    }
    setUploading(true);
    setDirty(true);
    setError("");
    setUploadErrors([]);
    try {
      for (const file of files) {
        setUploadName(file.name);
        setProgress(0);
        const parsed = imageUploadSchema.safeParse({
          size: file.size,
          mimeType: file.type,
        });
        if (!parsed.success) {
          setUploadErrors((current) => [
            ...current,
            `${file.name}: ${imageErrorMessages.INVALID_FILE}`,
          ]);
          continue;
        }
        const signed = await createUploadAction(parsed.data);
        if (!signed.success) {
          setUploadErrors((current) => [
            ...current,
            `${file.name}: ${signed.error.message}`,
          ]);
          continue;
        }
        const path = signed.data.path;
        setPhotos((current) => [
          ...current,
          { key: path, label: file.name, input: { kind: "new", path } },
        ]);
        try {
          await uploadImageToSignedUrl(
            signed.data.signedUrl,
            file,
            setProgress,
          );
          const verified = await verifyUploadAction(path);
          if (!verified.success) throw new Error(verified.error.message);
          setPhotos((current) =>
            current.map((photo) =>
              photo.key === path ? { ...photo, url: verified.data.url } : photo,
            ),
          );
        } catch {
          setPhotos((current) =>
            current.map((photo) =>
              photo.key === path
                ? {
                    ...photo,
                    error:
                      "Загрузка не завершена. Удалите файл и повторите попытку.",
                  }
                : photo,
            ),
          );
        }
      }
    } catch {
      setError("Не удалось загрузить изображения. Проверьте соединение.");
    } finally {
      setUploading(false);
      setUploadName("");
    }
  }

  function removePhoto(photo: FormPhoto) {
    if (busy || saved) return;
    setDirty(true);
    if (photo.input.kind === "existing") {
      setPhotos((current) => current.filter((item) => item.key !== photo.key));
      return;
    }
    const path = photo.input.path;
    startTransition(async () => {
      try {
        const failed = await clean([path]);
        if (failed.length) {
          setError("Не удалось удалить файл. Повторите удаление.");
          return;
        }
        setPhotos((current) =>
          current.filter((item) => item.key !== photo.key),
        );
        setCleanupFailed((current) => current.filter((item) => item !== path));
      } catch {
        setError("Не удалось удалить файл. Повторите удаление.");
      }
    });
  }

  function move(index: number, target: number) {
    setDirty(true);
    setPhotos((current) => {
      const next = [...current];
      const [photo] = next.splice(index, 1);
      next.splice(target, 0, photo);
      return next;
    });
  }

  const referenceOptions = (values: { id: string; name: string }[]) => [
    { value: "", label: "Выберите…" },
    ...values.map((value) => ({ value: value.id, label: value.name })),
  ];
  return (
    <>
      <h1 className="mb-8 font-serif text-3xl">
        {product ? "Редактирование товара" : "Новый товар"}
      </h1>
      {product ? (
        <p className="mb-6 break-all text-sm text-noir/60">
          Адрес товара: /product/{product.slug}
        </p>
      ) : null}
      <form
        ref={formRef}
        onSubmit={submit}
        onChange={() => setDirty(true)}
        noValidate
      >
        <fieldset
          disabled={busy || saved || uncertain}
          className="grid min-w-0 gap-8 lg:grid-cols-2"
        >
          <div className="grid min-w-0 content-start gap-6 border border-noir/10 bg-white p-5 sm:p-8">
            <Input
              id="product-name"
              name="name"
              label="Название"
              required
              defaultValue={product?.name ?? ""}
              error={fields.name}
              maxLength={200}
            />
            <Select
              id="product-brand"
              name="brandId"
              label="Бренд"
              required
              options={referenceOptions(references.brands)}
              defaultValue={product?.brandId ?? ""}
              error={fields.brandId}
            />
            <Select
              id="product-category"
              name="categoryId"
              label="Категория"
              required
              options={referenceOptions(references.categories)}
              defaultValue={product?.categoryId ?? ""}
              error={fields.categoryId}
            />
            <Input
              id="product-price"
              name="price"
              label="Цена, ₴"
              required
              inputMode="decimal"
              defaultValue={product?.price ?? ""}
              error={fields.price}
            />
            <Select
              id="product-availability"
              name="availability"
              label="Наличие"
              required
              options={availabilityOptions}
              defaultValue={product?.availability ?? "IN_STOCK"}
              error={fields.availability}
            />
            <Textarea
              id="product-description"
              name="description"
              label="Описание"
              rows={5}
              defaultValue={product?.description ?? ""}
              error={fields.description}
            />
            <section
              aria-labelledby="characteristics-title"
              className="grid gap-4"
            >
              <h2 id="characteristics-title" className="font-serif text-xl">
                Характеристики
              </h2>
              {characteristics.map((row, index) => (
                <div
                  key={row.key}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2"
                >
                  <Input
                    id={`characteristic-name-${row.key}`}
                    label="Название"
                    value={row.name}
                    error={fields[`characteristics.${index}.name`]}
                    onChange={(event) =>
                      setCharacteristics((current) =>
                        current.map((item) =>
                          item.key === row.key
                            ? { ...item, name: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <Input
                    id={`characteristic-value-${row.key}`}
                    label="Значение"
                    value={row.value}
                    error={fields[`characteristics.${index}.value`]}
                    onChange={(event) =>
                      setCharacteristics((current) =>
                        current.map((item) =>
                          item.key === row.key
                            ? { ...item, value: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    aria-label={`Удалить характеристику ${index + 1}`}
                    className="mt-5 min-h-11 min-w-11 text-danger"
                    onClick={() => {
                      setDirty(true);
                      setCharacteristics((current) =>
                        current.filter((item) => item.key !== row.key),
                      );
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
              {fields.characteristics ? (
                <p className="text-xs text-danger">{fields.characteristics}</p>
              ) : null}
              <button
                type="button"
                className="min-h-11 justify-self-start text-sm underline underline-offset-4"
                onClick={() => {
                  setDirty(true);
                  setCharacteristics((current) => [
                    ...current,
                    { key: crypto.randomUUID(), name: "", value: "" },
                  ]);
                }}
              >
                Добавить характеристику
              </button>
            </section>
          </div>
          <section
            aria-labelledby="photos-title"
            className="min-w-0 border border-noir/10 bg-white p-5 sm:p-8"
          >
            <h2 id="photos-title" className="mb-6 font-serif text-xl">
              Фото товара
            </h2>
            <div className="mb-6 border border-dashed border-noir/25 p-4">
              <Input
                id="product-photos"
                label="Загрузить фото"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                hint="JPG, PNG, WebP, до 5 МБ. Не более 20 фото."
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  void upload(files);
                }}
              />
            </div>
            {uploading ? (
              <div role="status" className="mb-4 break-words text-xs">
                Загрузка {uploadName}: {progress}%
                <progress
                  aria-label="Загрузка фото"
                  max={100}
                  value={progress}
                  className="h-1 w-full accent-gold"
                />
              </div>
            ) : null}
            {uploadErrors.map((message, index) => (
              <p
                key={index}
                role="alert"
                className="mb-4 break-all text-xs text-danger"
              >
                {message}
              </p>
            ))}
            {fields.photos ? (
              <p role="alert" className="mb-4 text-xs text-danger">
                {fields.photos}
              </p>
            ) : null}
            {photos.length ? (
              <ol className="grid grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-4">
                {photos.map((photo, index) => (
                  <li
                    key={photo.key}
                    className="grid content-start justify-items-start gap-2 border border-noir/10 p-3"
                  >
                    {photo.label ? (
                      <p className="max-w-full break-all text-xs text-noir/60">
                        {photo.label}
                      </p>
                    ) : null}
                    {photo.url ? (
                      <Image
                        src={photo.url}
                        alt={`Фото товара ${index + 1}`}
                        width={96}
                        height={96}
                        className="h-24 w-24 object-contain"
                      />
                    ) : (
                      <div className="flex h-24 w-24 items-center bg-fog p-2 text-xs text-noir/60">
                        Незавершённая загрузка
                      </div>
                    )}
                    {index === 0 ? (
                      <span className="text-xs text-emerald">Главное</span>
                    ) : (
                      <button
                        type="button"
                        className="min-h-11 text-xs underline"
                        onClick={() => move(index, 0)}
                      >
                        Сделать главным
                      </button>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={index === 0}
                        aria-label={`Фото ${index + 1} раньше`}
                        className="min-h-11 min-w-11 border border-noir/15 disabled:opacity-30"
                        onClick={() => move(index, index - 1)}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={index === photos.length - 1}
                        aria-label={`Фото ${index + 1} позже`}
                        className="min-h-11 min-w-11 border border-noir/15 disabled:opacity-30"
                        onClick={() => move(index, index + 1)}
                      >
                        →
                      </button>
                    </div>
                    <button
                      type="button"
                      className="min-h-11 text-xs text-danger underline"
                      onClick={() => removePhoto(photo)}
                    >
                      Удалить фото
                    </button>
                    {photo.error ? (
                      <p role="alert" className="text-xs text-danger">
                        {photo.error}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-noir/60">
                Без фото на витрине будет заглушка.
              </p>
            )}
          </section>
        </fieldset>
        {error ? (
          <p role="alert" className="mt-6 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <div className="mt-8 flex flex-wrap items-center gap-6">
          <Button
            type="submit"
            size="s"
            loading={pending}
            loadingLabel="Сохраняем…"
            disabled={uploading || saved || uncertain}
          >
            Сохранить
          </Button>
          {uncertain ? (
            <Button
              size="s"
              variant="dark"
              onClick={() => window.location.reload()}
            >
              Обновить страницу
            </Button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            className="min-h-11 text-sm underline underline-offset-4 disabled:opacity-40"
            onClick={() => {
              leaveForm.current = null;
              cancel();
            }}
          >
            {saved ? "К списку товаров / повторить очистку" : "Отмена"}
          </button>
        </div>
      </form>
      <Modal
        open={leaveHref !== null}
        title="Покинуть форму?"
        onClose={() => {
          if (!busy) setLeaveHref(null);
        }}
        footer={
          <>
            <Button
              variant="dark"
              size="s"
              disabled={busy}
              onClick={() => setLeaveHref(null)}
            >
              Остаться
            </Button>
            <Button
              size="s"
              disabled={busy}
              onClick={() => {
                if (leaveHref) cancel(leaveHref);
              }}
            >
              Удалить загрузки и выйти
            </Button>
          </>
        }
      >
        <p className="text-sm">
          Несохранённые изменения будут отменены. Новые загрузки будут удалены.
        </p>
        {error ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Modal>
    </>
  );
}
