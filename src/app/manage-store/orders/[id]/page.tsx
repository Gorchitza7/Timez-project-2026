import Link from "next/link";
import { notFound } from "next/navigation";
import { changeOrderStatusAction } from "@/actions/orders";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";
import { requireAdmin } from "@/server/auth/guard";
import { getManagedOrder } from "@/server/orders/queries";
import { orderDate, orderNumber } from "@/lib/validation/admin-order";
import { contactMethodLabels } from "@/lib/validation/order";
import { Panel } from "../../Panel";
export default async function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const order = await getManagedOrder(
    /^[1-9]\d*$/.test(id) ? Number(id) : null,
  );
  if (!order) notFound();
  const fields = [
    ["Имя", order.name],
    ["Телефон", order.phone],
    ["Email", order.email || "—"],
    ["Способ связи", contactMethodLabels[order.contactMethod]],
    ["Город", order.city],
    ["Комментарий", order.comment || "—"],
    ["Согласие на обработку данных", `Да, ${orderDate(order.consentAt)}`],
  ];
  return (
    <Panel>
      <Link
        href="/manage-store/orders"
        className="mb-6 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        К списку заявок
      </Link>
      <h1 className="font-serif text-3xl">Заявка {orderNumber(order.id)}</h1>
      <p className="mt-2 mb-8 text-sm text-noir/70">
        {orderDate(order.createdAt)} · время Киева
      </p>
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <section className="min-w-0 border border-noir/10 bg-white p-6">
          <h2 className="mb-6 font-serif text-xl">Покупатель</h2>
          <dl className="grid gap-4">
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-noir/60">{label}</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm wrap-break-word">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="min-w-0 border border-noir/10 bg-white p-6">
          <h2 className="mb-6 font-serif text-xl">Позиции заявки</h2>
          <ul className="divide-y divide-noir/10">
            {order.items.map((item) => (
              <li key={item.id} className="py-4 first:pt-0">
                <p className="font-medium wrap-break-word">{item.name}</p>
                <p className="text-sm text-noir/70">{item.brandName}</p>
                <p className="mt-2 text-sm">
                  {item.price} ₴ × {item.quantity} = {item.subtotal} ₴
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xl">Итого: {order.total} ₴</p>
          <OrderStatusSelect
            id={order.id}
            status={order.status}
            changeAction={changeOrderStatusAction}
          />
        </section>
      </div>
    </Panel>
  );
}
