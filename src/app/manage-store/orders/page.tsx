import { logoutAction } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import { requireAdmin } from "@/server/auth/guard";

export default async function OrdersPage() {
  await requireAdmin();
  return (
    <main className="min-h-dvh bg-surface px-6 py-10 text-noir">
      <div className="mx-auto max-w-page">
        <div className="flex items-center justify-between gap-6">
          <h1 className="font-serif text-3xl">Заявки</h1>
          <form action={logoutAction}>
            <Button type="submit" variant="dark" size="s">
              Выйти
            </Button>
          </form>
        </div>
        <p className="mt-8 text-sm text-noir/70">
          Раздел заявок пока недоступен.
        </p>
        <div className="mt-6">
          <Button href="/manage-store/images" variant="outline-light" size="s">
            Изображения товаров
          </Button>
        </div>
      </div>
    </main>
  );
}
