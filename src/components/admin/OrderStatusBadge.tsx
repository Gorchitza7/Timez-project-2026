import { Badge } from "@/components/ui/Badge";
import { orderStatusLabels } from "@/lib/constants";
import type { OrderStatus } from "@/lib/validation/admin-order";
const variants = {
  NEW: "new",
  IN_PROGRESS: "processing",
  CONFIRMED: "confirmed",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
} as const;
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge variant={variants[status]}>{orderStatusLabels[status]}</Badge>;
}
