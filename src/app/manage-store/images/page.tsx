import {
  createImageUploadAction,
  deleteImageAction,
  verifyImageUploadAction,
} from "@/actions/uploads";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { Button } from "@/components/ui/Button";
import { requireAdmin } from "@/server/auth/guard";

export default async function ImagesPage() {
  await requireAdmin();
  return (
    <main className="min-h-dvh bg-surface px-6 py-10 text-noir">
      <div className="mx-auto grid max-w-page gap-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <h1 className="font-serif text-3xl">Изображения товаров</h1>
          <Button href="/manage-store/orders" variant="dark" size="s">
            К заявкам
          </Button>
        </div>
        <p className="max-w-xl text-sm text-noir/70">
          Здесь можно загрузить и проверить изображение. Оно пока не
          привязывается к товару. После проверки удалите файл перед уходом со
          страницы.
        </p>
        <ImageUploader
          createUploadAction={createImageUploadAction}
          verifyUploadAction={verifyImageUploadAction}
          deleteAction={deleteImageAction}
        />
      </div>
    </main>
  );
}
