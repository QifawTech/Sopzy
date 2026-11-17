import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, type FoodCourtAppOrder } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

const statusStyles: Record<string, string> = {
  pending: "bg-yellow-50 text-yellow-700",
  confirmed: "bg-blue-50 text-blue-700",
  preparing: "bg-purple-50 text-purple-700",
  ready: "bg-green-50 text-green-700",
  handed_over: "bg-blue-50 text-blue-700",
  delivered: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-red-50 text-red-700",
  rejected: "bg-red-50 text-red-700",
};

export default function CounterAppOrdersPage() {
  const storeName = localStorage.getItem("store_name") || "Counter";
  const navigate = useNavigate();
  const [orders, setOrders] = useState<FoodCourtAppOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setOrders(await foodcourtApi.counterAppOrders());
    } catch {
      toast.error("Failed to load Sopzy orders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-4">
      <Breadcrumb items={[{ label: storeName }, { label: "Sopzy Orders" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Sopzy Orders</h1>
        <button onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-md border border-card-border px-3 py-1.5 text-sm text-subtle hover:text-heading">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-card-border bg-white">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="px-5 py-3 text-left text-xs font-medium text-subtle">Order ID</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-subtle">Order Date</th>
              <th className="px-5 py-3 text-right text-xs font-medium text-subtle">Your Total</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-subtle">Payment</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-subtle">Status</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-subtle">Details</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} className="border-b border-card-border last:border-0 hover:bg-muted-bg">
                <td className="px-5 py-3.5 text-sm font-medium text-heading whitespace-nowrap">{order.order_id}</td>
                <td className="px-5 py-3.5 text-sm text-subtle whitespace-nowrap">
                  {order.created_at ? new Date(order.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                </td>
                <td className="px-5 py-3.5 text-right text-sm font-medium text-heading">{formatCurrency(order.my_total || 0)}</td>
                <td className="px-5 py-3.5 text-sm capitalize text-subtle">{order.payment_status}</td>
                <td className="px-5 py-3.5">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyles[order.status] || "bg-gray-100 text-gray-700"}`}>
                    {order.status}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  <button
                    onClick={() => navigate(`/store-admin/counter-app-orders/${order.id}`)}
                    className="inline-flex rounded-md p-1.5 text-subtle hover:bg-gray-100 hover:text-heading"
                    aria-label={`View ${order.order_id}`}
                  >
                    <Eye size={16} />
                  </button>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-sm text-subtle">No Sopzy orders today.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
