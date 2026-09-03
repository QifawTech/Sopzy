import { cn } from "@/lib/utils";
import type { OrderStatus, PaymentStatus } from "@/types";

const orderStatusColors: Record<OrderStatus, string> = {
  pending: "bg-yellow-50 text-yellow-700",
  confirmed: "bg-blue-50 text-blue-700",
  preparing: "bg-purple-50 text-purple-700",
  ready: "bg-green-50 text-green-700",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-50 text-red-700",
  rejected: "bg-red-50 text-red-700",
};

const paymentStatusColors: Record<PaymentStatus, string> = {
  unpaid: "bg-red-50 text-red-700",
  paid: "bg-green-50 text-green-700",
  refunded: "bg-gray-50 text-gray-700",
};

interface OrderStatusBadgeProps {
  status: OrderStatus | PaymentStatus;
  type?: "order" | "payment";
}

export function OrderStatusBadge({ status, type = "order" }: OrderStatusBadgeProps) {
  const colors = type === "payment"
    ? paymentStatusColors[status as PaymentStatus]
    : orderStatusColors[status as OrderStatus];

  return (
    <span className={cn("px-2.5 py-1 text-xs font-medium rounded-full capitalize", colors || "bg-gray-50 text-gray-700")}>
      {status}
    </span>
  );
}
