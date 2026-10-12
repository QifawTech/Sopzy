import { Link } from "react-router-dom";
import { Eye, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency, formatDate } from "@/lib/utils";
import { orderApi } from "@/lib/api";
import type { Order, PaymentMethod } from "@/types";

interface OrdersTableProps {
  orders: Order[];
  isRestaurant?: boolean;
  showStatus?: boolean;
  variant?: "pos" | "app";
  canDelete?: boolean;
  onDeleted?: () => void;
}

const statusStyles: Record<string, string> = {
  pending: "bg-yellow-50 text-yellow-700",
  confirmed: "bg-blue-50 text-blue-700",
  preparing: "bg-purple-50 text-purple-700",
  ready: "bg-green-50 text-green-700",
  delivered: "bg-emerald-50 text-emerald-700",
  held: "bg-yellow-50 text-yellow-700",
  cancelled: "bg-red-50 text-red-700",
  rejected: "bg-red-50 text-red-700",
  paid: "bg-green-50 text-green-700",
};

const paymentStyles: Record<string, string> = {
  paid: "bg-green-50 text-green-700",
  unpaid: "bg-yellow-50 text-yellow-700",
  refunded: "bg-gray-100 text-gray-700",
};

export function OrdersTable({ orders, isRestaurant, showStatus, variant, canDelete, onDeleted }: OrdersTableProps) {
  const currentUserId = localStorage.getItem("user_id");
  // POS page mixes counter billing + scanner rows, so type stays visible.
  // Sopzy page: every row is App + taken by system, both useless.
  const hideType = variant === "app";
  const hideTakenBy = variant === "app";
  const hideServicePay = variant === "app";

  const getTakenByLabel = (order: Order) => {
    if (!order.taken_by) return "Admin";
    if (order.taken_by === currentUserId) return "Admin";
    return order.taken_by_name || "Staff";
  };

  const getOrderTypeLabel = (order: Order) => {
    if (order.order_type === "captain_pos") return "POS";
    if (order.order_type === "pos") return "POS";
    if (order.order_type === "website") return "Scanner";
    return order.order_type;
  };

  const getOrderTypeStyle = (order: Order): string => {
    if (order.order_type === "website") return "bg-green-50 text-green-700";
    if (order.order_type === "app") return "bg-purple-50 text-purple-700";
    return "bg-blue-50 text-blue-700";
  };

  const getServiceLabel = (order: Order): string => {
    const method = order.restaurant_service?.method;
    if (method === "dine_in") {
      const table = order.restaurant_service?.table_number;
      return table ? `Dine-in · T${table}` : "Dine-in";
    }
    if (method === "takeaway") return "Takeaway";
    if (method === "delivery") return "Delivery";
    return "-";
  };

  const isMobileOrder = (order: Order): boolean => order.order_type === "app";

  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order ID</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order Date</th>
              {!hideType && <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order Type</th>}
              {!hideServicePay && <th className="text-left text-xs font-medium text-subtle px-5 py-3">Service</th>}
              {!hideTakenBy && <th className="text-left text-xs font-medium text-subtle px-5 py-3">Taken By</th>}
              {!hideServicePay && <th className="text-left text-xs font-medium text-subtle px-5 py-3">Payment Method</th>}
              {(isRestaurant || showStatus) && (
                <>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Payment</th>
                </>
              )}
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Order Amount</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5 text-sm font-medium text-heading">{order.order_id}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{formatDate(order.order_date || order.created_at)}</td>
                {!hideType && (
                <td className="px-5 py-3.5">
                  <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${getOrderTypeStyle(order)}`}>{getOrderTypeLabel(order)}</span>
                </td>
                )}
                {!hideServicePay && (
                <td className="px-5 py-3.5">
                  <span className="flex flex-wrap items-center gap-1">
                    <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-50 text-blue-700">
                      {getServiceLabel(order)}
                    </span>
                    {isMobileOrder(order) && (
                      <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-purple-50 text-purple-700">
                        App
                      </span>
                    )}
                  </span>
                </td>
                )}
                {!hideTakenBy && <td className="px-5 py-3.5 text-sm text-subtle">{getTakenByLabel(order)}</td>}
                {!hideServicePay && (
                <td className="px-5 py-3.5">
                  <PaymentMethodBadge
                    method={order.payment_method}
                    isSplit={order.is_split_payment}
                    cashAmount={order.cash_amount}
                    upiAmount={order.upi_amount}
                    masked={isRestaurant && order.payment_status !== "paid"}
                  />
                </td>
                )}
                {(isRestaurant || showStatus) && (
                  <>
                    <td className="px-5 py-3.5">
                      <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${statusStyles[order.status] || "bg-gray-100 text-gray-700"}`}>
                        {order.status === "delivered" ? "Served" : order.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${paymentStyles[order.payment_status] || "bg-gray-100 text-gray-700"}`}>
                        {order.payment_status}
                      </span>
                    </td>
                  </>
                )}
                <td className="px-5 py-3.5 text-right text-sm font-medium text-heading">{formatCurrency(order.order_total)}</td>
                <td className="px-5 py-3.5 text-right">
                  <Link to={`/store-admin/orders/${order._id || order.order_id}`} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors inline-flex">
                    <Eye size={16} />
                  </Link>
                  {canDelete && (
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete order ${order.order_id}? Gone forever.`)) return;
                        try {
                          await orderApi.remove(order._id || order.order_id);
                          toast.success("Order deleted");
                          onDeleted?.();
                        } catch {
                          toast.error("Delete failed");
                        }
                      }}
                      className="p-1.5 text-danger hover:bg-red-50 rounded-md transition-colors inline-flex"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr><td colSpan={((isRestaurant || showStatus) ? 10 : 8) - (hideType ? 1 : 0) - (hideTakenBy ? 1 : 0) - (hideServicePay ? 2 : 0)} className="px-5 py-8 text-center text-subtle text-sm">No orders found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const paymentMethodStyles: Record<PaymentMethod, string> = {
  cash: "bg-yellow-50 text-yellow-700",
  upi: "bg-purple-50 text-purple-700",
};

function PaymentMethodBadge({ method, isSplit, cashAmount, upiAmount, masked }: { method?: PaymentMethod | string; isSplit?: boolean; cashAmount?: number | null; upiAmount?: number | null; masked?: boolean }) {
  if (masked) {
    return (
      <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-500">
        –
      </span>
    );
  }
  if (isSplit) {
    return (
      <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-50 text-blue-700 capitalize">
        Cash + UPI
      </span>
    );
  }
  const label = (method === "split") ? "Cash + UPI" : method;
  return (
    <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${(method && paymentMethodStyles[method as PaymentMethod]) || "bg-gray-100 text-gray-700"}`}>
      {label || "-"}
    </span>
  );
}
