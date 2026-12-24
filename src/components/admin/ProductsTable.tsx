"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { Toast } from "@/components/ui/Toast";
import { availabilityLabels } from "@/lib/constants";
import { catalogPageNumbers } from "@/lib/catalog";
import type {
  AdminProductListItem,
  ProductActionResult,
} from "@/lib/validation/admin-product";

export const availabilityOptions = Object.entries(availabilityLabels).map(
  ([value, label]) => ({ value, label }),
);

export function ProductsTable({
  products,
  page,
  total,
  pageSize,
  changeAction,
  deleteAction,
}: {
  products: AdminProductListItem[];
  page: number;
  total: number;
  pageSize: number;
  changeAction: (input: unknown) => Promise<ProductActionResult>;
  deleteAction: (id: unknown) => Promise<ProductActionResult>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState<AdminProductListItem | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  function mutate(
    operation: () => Promise<ProductActionResult>,
    message: string,
  ) {
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await operation();
        if (!result.success) {
          setError(result.error.message);
          return;
        }
        setDeleting(null);
        setToast(message);
        router.refresh();
      } catch {
        setError(
          "Не удалось выполнить действие. Обновите страницу и попробуйте ещё раз.",
        );
      }
    });
  }
  const pages = Math.ceil(total / pageSize);
  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">Товары</h1>
        <Button href="/manage-store/products/new" size="s">
          Создать товар
        </Button>
      </div>
      {error && !deleting ? (
        <p role="alert" className="mb-4 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {products.length ? (
        <div
          className="overflow-x-auto border border-noir/10 bg-white"
          role="region"
          aria-label="Список товаров"
          tabIndex={0}
        >
          <table className="w-full min-w-240 text-left text-sm">
            <thead className="border-b border-noir/15 text-eyebrow tracking-pill text-noir/60 uppercase">
              <tr>
                {[
                  "Фото",
                  "Название",
                  "Бренд",
                  "Категория",
                  "Цена",
                  "Наличие",
                  "Действия",
                ].map((label) => (
                  <th key={label} scope="col" className="p-4 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr
                  key={product.id}
                  className="border-b border-noir/10 last:border-0 hover:bg-mist"
                >
                  <td className="p-4">
                    <Image
                      src={product.photos[0]?.url ?? "/placeholder-product.svg"}
                      alt=""
                      width={48}
                      height={48}
                      className="h-12 w-12 object-contain"
                    />
                  </td>
                  <th scope="row" className="max-w-72 p-4 font-medium">
                    <Link
                      href={`/manage-store/products/${product.id}`}
                      className="hover:text-emerald"
                    >
                      {product.name}
                    </Link>
                  </th>
                  <td className="p-4">{product.brandName}</td>
                  <td className="p-4">{product.categoryName}</td>
                  <td className="whitespace-nowrap p-4">{product.price} ₴</td>
                  <td className="min-w-48 p-4">
                    <Select
                      id={`availability-${product.id}`}
                      label={
                        <span className="sr-only">Наличие: {product.name}</span>
                      }
                      options={availabilityOptions}
                      value={product.availability}
                      disabled={pending}
                      onChange={(event) =>
                        mutate(
                          () =>
                            changeAction({
                              id: product.id,
                              availability: event.target.value,
                            }),
                          "Наличие обновлено.",
                        )
                      }
                    />
                  </td>
                  <td className="p-4">
                    <div className="flex flex-wrap gap-3">
                      <Link
                        href={`/manage-store/products/${product.id}`}
                        className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-emerald"
                      >
                        Редактировать
                      </Link>
                      <button
                        type="button"
                        className="min-h-11 text-danger underline underline-offset-4"
                        disabled={pending}
                        onClick={() => {
                          setError("");
                          setDeleting(product);
                        }}
                      >
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border border-noir/10 bg-white p-8 text-sm text-noir/70">
          Товаров пока нет.
        </p>
      )}
      {pages > 1 ? (
        <nav
          aria-label="Страницы товаров"
          className="mt-8 flex flex-wrap justify-center gap-2"
        >
          {page > 1 ? <PageLink page={page - 1}>Назад</PageLink> : null}
          {catalogPageNumbers(page, pages).map((number, index) =>
            number === "ellipsis" ? (
              <span key={`gap-${index}`} className="p-3">
                …
              </span>
            ) : (
              <PageLink key={number} page={number} current={number === page}>
                {number}
              </PageLink>
            ),
          )}
          {page < pages ? <PageLink page={page + 1}>Вперёд</PageLink> : null}
        </nav>
      ) : null}
      <Modal
        open={deleting !== null}
        onClose={() => {
          if (!pending) setDeleting(null);
        }}
        title="Удалить товар?"
        footer={
          <>
            <Button
              variant="dark"
              size="s"
              disabled={pending}
              onClick={() => setDeleting(null)}
            >
              Отмена
            </Button>
            <Button
              variant="destructive"
              size="s"
              loading={pending}
              loadingLabel="Удаляем…"
              onClick={() => {
                if (deleting)
                  mutate(() => deleteAction(deleting.id), "Товар удалён.");
              }}
            >
              Удалить
            </Button>
          </>
        }
      >
        <p className="text-sm">
          Товар пропадёт из каталога, заявки сохранят данные о нём.
        </p>
        {error ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Modal>
      <Toast open={!!toast} message={toast} onClose={() => setToast("")} />
    </>
  );
}

function PageLink({
  page,
  current,
  children,
}: {
  page: number;
  current?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={
        page === 1
          ? "/manage-store/products"
          : `/manage-store/products?page=${page}`
      }
      aria-current={current ? "page" : undefined}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center border px-3 text-sm ${current ? "border-emerald bg-emerald text-white" : "border-noir/15 bg-white hover:border-gold"}`}
    >
      {children}
    </Link>
  );
}
