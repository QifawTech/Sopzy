import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { deliveryApi, foodcourtApi, orderApi, type FoodCourtAppOrder } from "@/lib/api";

type Partner = { id: string; name: string; phone: string; is_available: boolean };

const statusStyles: Record<string, string> = {
  pending: "bg-yellow-50 text-yellow-700",
  confirmed: "bg-blue-50 text-blue-700",
  preparing: "bg-purple-50 text-purple-700",
  ready: "bg-green-50 text-green-700",
  handed_over: "bg-blue-50 text-blue-700",
};

export function HallLiveOrdersPanel({ hallId }: { hallId: string }) {
  const [orders, setOrders] = useState<FoodCourtAppOrder[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback((): void => {
    if (!hallId) return;
    foodcourtApi.hallAppOrders(hallId).then(setOrders).catch(() => {});
  }, [hallId]);

  useEffect(() => {
    load();
    deliveryApi.partners().then(setPartners).catch(() => {});
    const timer = window.setInterval(load, 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const run = async (orderId: string, fn: () => Promise<unknown>, success: string): Promise<void> => {
    setBusy(orderId);
    try {
      await fn();
      toast.success(success);
      load();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not update order");
    } finally {
      setBusy(null);
    }
  };

  const assign = (order: FoodCourtAppOrder): void => {
    const partnerId = picks[order.order_id];
    if (!partnerId) {
      toast.error("Pick a rider first");
      return;
    }
    void run(order.order_id, () => orderApi.assignDelivery(order.order_id, partnerId), "Rider assigned");
  };

  const live = orders.filter((o) => !["delivered", "cancelled", "rejected"].includes(o.status));
  if (live.length === 0) return null;

  return (
    <div className="shrink-0">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-heading">Live Sopzy Orders ({live.length})</h3>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {live.map((order) => {
          const readyCounters = (order.counters || []).filter((c) => c.ready).length;
          const counterCount = (order.counters || []).length;
          return (
            <div key={order.id} className="w-72 shrink-0 rounded-xl border border-card-border bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-heading">{order.order_id}</span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium capitalize ${statusStyles[order.status] || "bg-gray-100 text-gray-700"}`}>
                  {order.status.replaceAll("_", " ")}
                </span>
              </div>
              <p className="mt-1 text-xs text-subtle">
                {readyCounters}/{counterCount} counters packed
                {order.prep_minutes ? ` · ~${order.prep_minutes} min` : ""}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                {(order.status === "pending" || order.status === "confirmed") && (
                  <span className="text-xs font-medium text-amber-600">Waiting for counters to accept</span>
                )}
                {order.status === "preparing" && (
                  order.all_ready ? (
                    <button
                      disabled={busy === order.order_id}
                      onClick={() => void run(order.order_id, () => orderApi.updateStatus(order.order_id, { status: "ready" }), "Order ready")}
                      className="rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      Mark Ready
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-amber-600">Waiting for {counterCount - readyCounters} counter(s)</span>
                  )
                )}
                {order.status === "ready" && !order.delivery_accepted && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={picks[order.order_id] || ""}
                      onChange={(e) => setPicks((p) => ({ ...p, [order.order_id]: e.target.value }))}
                      className="rounded-md border border-card-border px-2 py-1.5 text-xs text-body"
                    >
                      <option value="">Assign rider</option>
                      {partners.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}{p.is_available ? "" : " (offline)"}</option>
                      ))}
                    </select>
                    <button
                      disabled={busy === order.order_id}
                      onClick={() => assign(order)}
                      className="rounded-md border border-card-border px-2.5 py-1.5 text-xs font-medium text-heading disabled:opacity-50"
                    >
                      Assign
                    </button>
                  </div>
                )}
                {order.status === "ready" && order.delivery_accepted && (
                  <button
                    disabled={busy === order.order_id}
                    onClick={() => void run(order.order_id, () => orderApi.handoverDelivery(order.order_id), "Handed over to rider")}
                    className="rounded-md bg-purple-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                  >
                    Hand Over
                  </button>
                )}
                {order.status === "handed_over" && <span className="text-xs font-medium text-purple-700">With rider</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
