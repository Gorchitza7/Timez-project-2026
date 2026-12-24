import { Button } from "@/components/ui/Button";
import { requireAdmin } from "@/server/auth/guard";
import { Panel } from "../Panel";

export default async function OrdersPage() {
  await requireAdmin();
  return (
    <Panel>
      <div className="flex items-center justify-between gap-6">
        <h1 className="font-serif text-3xl">Заявки</h1>
      </div>
      <p className="mt-8 text-sm text-noir/70">
        Раздел заявок пока недоступен.
      </p>
      <div className="mt-6">
        <Button href="/manage-store/images" variant="outline-light" size="s">
          Изображения товаров
        </Button>
      </div>
    </Panel>
  );
}
