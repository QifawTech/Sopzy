import { Link } from "react-router-dom";
import { Eye } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Order, PaymentMethod } from "@/types";

interface OrdersTableProps {
  orders: Order[];
}

export function OrdersTable({ orders }: OrdersTableProps) {
  const currentUserId = localStorage.getItem("user_id");

  const getTakenByLabel = (order: Order) => {
    if (!order.taken_by) return "Admin";
    if (order.taken_by === currentUserId) return "Admin";
    return order.taken_by_name || "Staff";
  };

  const getOrderTypeLabel = (order: Order) => {
    if (order.order_type === "captain_pos") return "Captain POS";
    if (order.order_type === "pos") return "POS";
    return order.order_type;
  };

  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order ID</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order Date</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order Type</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Taken By</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Payment Method</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Order Amount</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5 text-sm font-medium text-heading">{order.order_id}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{formatDate(order.order_date || order.created_at)}</td>
                <td className="px-5 py-3.5">
                  <span className="px-5 py-3.5 text-sm text-subtle capitalize">{getOrderTypeLabel(order)}</span>
                </td>
                <td className="px-5 py-3.5 text-sm text-subtle">{getTakenByLabel(order)}</td>
                <td className="px-5 py-3.5">
                  <PaymentMethodBadge method={order.payment_method} isSplit={order.is_split_payment} cashAmount={order.cash_amount} upiAmount={order.upi_amount} />
                </td>
                <td className="px-5 py-3.5 text-right text-sm font-medium text-heading">{formatCurrency(order.order_total)}</td>
                <td className="px-5 py-3.5 text-right">
                  <Link to={`/store-admin/orders/${order.order_id}`} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors inline-flex">
                    <Eye size={16} />
                  </Link>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr><td colSpan={7} className="px-5 py-8 text-center text-subtle text-sm">No orders found</td></tr>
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

function PaymentMethodBadge({ method, isSplit, cashAmount, upiAmount }: { method?: PaymentMethod | string; isSplit?: boolean; cashAmount?: number | null; upiAmount?: number | null }) {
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
