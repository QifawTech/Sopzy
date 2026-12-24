import { Link } from "react-router-dom";
import { Eye } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { FranchiseOrderSummary } from "@/types";

interface FranchiseOrdersTableProps {
  orders: FranchiseOrderSummary[];
  detailBasePath: string;
  mode: "pos" | "app";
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

function itemsSummary(order: FranchiseOrderSummary): string {
  const items = order.items ?? [];
  if (items.length === 0) return "-";
  const visible = items.slice(0, 2).map((i) => `${i.item_name} ×${i.quantity}`).join(", ");
  return items.length > 2 ? `${visible} +${items.length - 2} more` : visible;
}

function paymentLabel(order: FranchiseOrderSummary): string {
  if (order.is_split_payment) return "Cash + UPI";
  if (order.payment_method === "upi") return "UPI";
  if (order.payment_method === "cash") return "Cash";
  return order.payment_method || "-";
}

export function FranchiseOrdersTable({ orders, detailBasePath, mode }: FranchiseOrdersTableProps) {
  return (
    <div className="bg-white rounded-xl border border-card-border overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">
                {mode === "app" ? "Customer" : "Taken by"}
              </th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Items</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Payment</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Total</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">View</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5">
                  <Link to={`${detailBasePath}/${order._id}`} className="text-sm font-medium text-heading hover:text-coral">
                    {order.order_id || order._id}
                  </Link>
                  <p className="text-xs text-subtle mt-0.5">{formatDate(order.created_at)}</p>
                </td>
                <td className="px-5 py-3.5 text-sm text-subtle">
                  {mode === "app" ? (order.customer_phone || "-") : (order.taken_by_name || "Admin")}
                </td>
                <td className="px-5 py-3.5 text-sm text-subtle max-w-xs">
                  <p className="truncate">{itemsSummary(order)}</p>
                </td>
                <td className="px-5 py-3.5">
                  <p className="text-sm text-subtle">{paymentLabel(order)}</p>
                  <span className={`inline-block mt-1 px-2 py-0.5 text-[11px] font-medium rounded-full capitalize ${paymentStyles[order.payment_status] || "bg-gray-100 text-gray-700"}`}>
                    {order.payment_status}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${statusStyles[order.status] || "bg-gray-100 text-gray-700"}`}>
                    {order.status === "delivered" ? "Served" : order.status}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right text-sm font-medium text-heading whitespace-nowrap">
                  {formatCurrency(order.order_total)}
                </td>
                <td className="px-5 py-3.5 text-right">
                  <Link
                    to={`${detailBasePath}/${order._id}`}
                    className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors inline-flex"
                    title="View order"
                  >
                    <Eye size={16} />
                  </Link>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-subtle text-sm">No orders found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
