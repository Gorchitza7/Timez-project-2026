import { OrdersTable } from "@/components/admin/OrdersTable";
import { requireAdmin } from "@/server/auth/guard";
import { listManagedOrders } from "@/server/orders/queries";
import { parseOrderParams } from "@/lib/validation/admin-order";
import { Panel } from "../Panel";
export default async function OrdersPage(
  {
    searchParams,
  }: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
  } = { searchParams: Promise.resolve({}) },
) {
  await requireAdmin();
  const { page, status } = parseOrderParams(await searchParams);
  const data = await listManagedOrders(page, status);
  return (
    <Panel>
      <OrdersTable {...data} status={status} />
    </Panel>
  );
}
