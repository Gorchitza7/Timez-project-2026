import { requireAdmin } from "@/server/auth/guard";

export default async function ManageAboutPage() {
  await requireAdmin();
  return (
    <>
      <h1 className="font-serif text-3xl">О магазине</h1>
      <p className="mt-8 text-sm text-noir/70">
        Редактирование информации о магазине пока недоступно.
      </p>
    </>
  );
}
