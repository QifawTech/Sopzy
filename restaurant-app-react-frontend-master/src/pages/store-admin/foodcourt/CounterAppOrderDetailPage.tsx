import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { Clock, CreditCard, Hash, Loader2, MapPin, Phone, Timer } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, type FoodCourtAppOrder } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";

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

function label(value: string): string {
  return value.replaceAll("_", " ");
}

function counterStatus(item: FoodCourtAppOrder["items"][number]): string {
  if (item.status === "rejected") return "Rejected";
  if (item.counter_status === "ready") return "Packed";
  if (item.counter_status === "accepted") return "Preparing";
  return "Waiting";
}

export default function CounterAppOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const storeName = localStorage.getItem("store_name") || "Counter";
  const [order, setOrder] = useState<FoodCourtAppOrder | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    foodcourtApi.counterAppOrders()
      .then((orders) => {
        if (!alive) return;
        setOrder(orders.find((o) => o.id === id || o.order_id === id) ?? null);
      })
      .catch(() => {
        if (alive) setOrder(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  if (!order) return <div className="py-12 text-center text-subtle">Order not found</div>;

  return (
    <div className="mx-auto space-y-6">
      <Breadcrumb
        items={[
          { label: storeName },
          { label: "Sopzy Orders", path: "/store-admin/counter-app-orders" },
          { label: order.order_id },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="overflow-hidden rounded-xl border border-card-border bg-white">
            <div className="border-b border-card-border px-5 py-4">
              <h3 className="text-sm font-semibold text-heading">Ordered Items</h3>
            </div>
            <div className="divide-y divide-card-border">
              {order.items.map((item, index) => (
                <div key={`${item.item_id}-${item.variant || ""}-${index}`} className="flex items-center justify-between px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted-bg">
                      <span className="text-xs font-bold text-subtle">{item.quantity}x</span>
                    </div>
                    <div className="min-w-0">
                      <p className={`truncate text-sm font-medium ${item.status === "rejected" ? "text-subtle line-through" : "text-heading"}`}>
                        {item.item_name}
                      </p>
                      {(item.variant || (item.addons?.length ?? 0) > 0) && (
                        <p className="truncate text-xs text-subtle">
                          {[item.variant, (item.addons ?? []).map((a) => a.name).join(", ")].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <p className="text-xs text-subtle">{formatCurrency(item.item_price)} each</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${item.status === "rejected" ? "bg-red-50 text-red-700" : item.counter_status === "ready" ? "bg-green-50 text-green-700" : item.counter_status === "accepted" ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-600"}`}>
                          {counterStatus(item)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className={`ml-3 text-sm font-semibold ${item.status === "rejected" ? "text-subtle line-through" : "text-heading"}`}>
                    {formatCurrency(item.row_total)}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-2 border-t border-card-border bg-muted-bg/50 px-5 py-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-subtle">Your Total</span>
                <span className="text-xl font-bold text-heading">{formatCurrency(order.my_total || 0)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-subtle">Order Total</span>
                <span className="text-sm font-medium text-heading">{formatCurrency(order.order_total)}</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-subtle">Only your counter&apos;s items are shown here.</p>
        </div>

        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-card-border bg-white">
            <div className="border-b border-card-border px-5 py-4">
              <h3 className="text-sm font-semibold text-heading">Order Info</h3>
            </div>
            <div className="space-y-3 px-5 py-4">
              <InfoRow icon={<Hash size={14} />} label="Order ID" value={order.order_id} />
              <InfoRow icon={<Clock size={14} />} label="Order Date" value={formatDate(order.created_at)} />
              <div className="flex items-start justify-between gap-2">
                <div className="flex shrink-0 items-center gap-2 text-subtle">
                  <CreditCard size={14} />
                  <span className="text-xs font-medium">Order Status</span>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusStyles[order.status] || "bg-gray-100 text-gray-700"}`}>
                  {label(order.status)}
                </span>
              </div>
              <InfoRow icon={<CreditCard size={14} />} label="Payment" value={label(order.payment_status)} capitalize />
              {order.prep_minutes != null && <InfoRow icon={<Timer size={14} />} label="Prep Time" value={`${order.prep_minutes} min`} />}
              {order.customer_phone && <InfoRow icon={<Phone size={14} />} label="Phone" value={order.customer_phone} />}
              {order.address && <InfoRow icon={<MapPin size={14} />} label="Address" value={order.address} />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon, label: title, value, capitalize }: { icon: ReactNode; label: string; value: string; capitalize?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="flex shrink-0 items-center gap-2 text-subtle">
        {icon}
        <span className="text-xs font-medium">{title}</span>
      </div>
      <span className={`text-right text-sm font-medium text-heading ${capitalize ? "capitalize" : ""}`}>{value}</span>
    </div>
  );
}
