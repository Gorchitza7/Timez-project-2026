import Link from "next/link";
import { orderStatusLabels } from "@/lib/constants";
import { catalogPageNumbers } from "@/lib/catalog";
import {
  orderDate,
  orderNumber,
  orderPageHref,
  type ManagedOrderSummary,
  type OrderStatus,
} from "@/lib/validation/admin-order";
import { OrderStatusBadge } from "./OrderStatusBadge";
export function OrdersTable({
  orders,
  page,
  total,
  pageSize,
  status,
}: {
  orders: ManagedOrderSummary[];
  page: number;
  total: number;
  pageSize: number;
  status?: OrderStatus;
}) {
  const pages = Math.ceil(total / pageSize);
  return (
    <>
      <h1 className="mb-8 font-serif text-3xl">Заявки</h1>
      <nav aria-label="Фильтр по статусу" className="mb-6 flex flex-wrap gap-2">
        {[
          { value: undefined, label: "Все" },
          ...Object.entries(orderStatusLabels).map(([value, label]) => ({
            value: value as OrderStatus,
            label,
          })),
        ].map((option) => (
          <Link
            key={option.value ?? "all"}
            href={orderPageHref(1, option.value)}
            aria-current={status === option.value ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-xs ${status === option.value ? "border-emerald bg-emerald text-white" : "border-noir/15 bg-white hover:border-gold"}`}
          >
            {option.label}
          </Link>
        ))}
      </nav>
      {orders.length ? (
        <div
          role="region"
          aria-label="Список заявок"
          tabIndex={0}
          className="overflow-x-auto border border-noir/10 bg-white"
        >
          <table className="w-full min-w-200 text-left text-sm">
            <thead className="border-b border-noir/15 text-eyebrow uppercase tracking-pill text-noir/60">
              <tr>
                {[
                  "Номер",
                  "Дата (Киев)",
                  "Имя",
                  "Телефон",
                  "Сумма",
                  "Статус",
                ].map((label) => (
                  <th key={label} scope="col" className="p-4 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr
                  key={order.id}
                  className="border-b border-noir/10 last:border-0 hover:bg-mist"
                >
                  <th scope="row" className="p-4 font-medium">
                    <Link
                      prefetch={false}
                      href={`/manage-store/orders/${order.id}`}
                      className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-emerald"
                    >
                      {orderNumber(order.id)}
                    </Link>
                  </th>
                  <td className="whitespace-nowrap p-4">
                    <time dateTime={order.createdAt}>
                      {orderDate(order.createdAt)}
                    </time>
                  </td>
                  <td className="max-w-64 p-4 wrap-break-word">{order.name}</td>
                  <td className="whitespace-nowrap p-4">{order.phone}</td>
                  <td className="whitespace-nowrap p-4">{order.total} ₴</td>
                  <td className="p-4">
                    <OrderStatusBadge status={order.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border border-noir/10 bg-white p-8 text-sm text-noir/70">
          {status ? "Заявок с этим статусом нет." : "Заявок пока нет."}
        </p>
      )}
      {pages > 1 ? (
        <nav
          aria-label="Страницы заявок"
          className="mt-8 flex flex-wrap justify-center gap-2"
        >
          {[
            ...(page > 1 ? [{ number: page - 1, label: "Назад" }] : []),
            ...catalogPageNumbers(page, pages).map((number) => ({
              number,
              label: String(number),
            })),
            ...(page < pages ? [{ number: page + 1, label: "Вперёд" }] : []),
          ].map((item, index) =>
            typeof item.number === "number" ? (
              <Link
                key={index}
                href={orderPageHref(item.number, status)}
                aria-current={item.number === page ? "page" : undefined}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center border px-3 text-sm ${item.number === page ? "border-emerald bg-emerald text-white" : "border-noir/15 bg-white hover:border-gold"}`}
              >
                {item.label}
              </Link>
            ) : (
              <span key={index} className="p-3">
                …
              </span>
            ),
          )}
        </nav>
      ) : null}
    </>
  );
}
