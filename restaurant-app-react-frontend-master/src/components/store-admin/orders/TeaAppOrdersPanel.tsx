import { useEffect, useState } from "react";
import { toast } from "sonner";
import { deliveryApi, orderApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { Order } from "@/types";

interface TeaAppOrdersPanelProps {
  orders: Order[];
  onChanged: () => void;
}

export function TeaAppOrdersPanel({ orders, onChanged }: TeaAppOrdersPanelProps) {
  const [partners, setPartners] = useState<{ id: string; name: string; phone: string; is_available: boolean }[]>([]);
  const [assignSel, setAssignSel] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [prepOrder, setPrepOrder] = useState<Order | null>(null);
  const [prepMins, setPrepMins] = useState("20");

  useEffect(() => {
    deliveryApi.partners().then(setPartners).catch(() => {});
  }, []);

  const run = async (orderId: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(orderId);
    try {
      await fn();
      toast.success(success);
      onChanged();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not update order");
    } finally {
      setBusy(null);
    }
  };

  const openPrep = (order: Order) => {
    setPrepOrder(order);
    setPrepMins(order.prep_minutes ? String(order.prep_minutes) : "20");
  };

  const confirmPrep = async () => {
    if (!prepOrder) return;
    const mins = Number(prepMins);
    if (!Number.isInteger(mins) || mins < 5 || mins > 90) {
      toast.error("Enter minutes from 5 to 90");
      return;
    }
    const order = prepOrder;
    setPrepOrder(null);
    await run(
      order.order_id,
      () => orderApi.updateStatus(order.order_id, { status: "preparing", prep_minutes: mins }),
      `Order accepted — ready in ${mins} min`
    );
  };

  const reject = (order: Order) => {
    if (!window.confirm("Reject this order? Any paid amount will be recorded as refunded.")) return;
    void run(order.order_id, () => orderApi.rejectOrder(order.order_id), `${order.order_id} rejected`);
  };

  const assign = (order: Order) => {
    const partnerId = assignSel[order.order_id];
    if (!partnerId) {
      toast.error("Pick a rider first");
      return;
    }
    void run(order.order_id, () => orderApi.assignDelivery(order.order_id, partnerId), "Rider assigned");
  };

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {orders.map((order) => {
          const badge =
            order.status === "pending"
              ? "bg-yellow-100 text-yellow-800"
              : order.status === "preparing"
                ? "bg-purple-100 text-purple-800"
                : order.status === "ready"
                  ? "bg-green-100 text-green-800"
                  : "bg-gray-100 text-gray-700";
          const riderName = partners.find((p) => p.id === order.delivery_partner_id)?.name;
          return (
            <div key={order.order_id} className="rounded-xl border border-card-border bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-heading">#{order.order_id.toUpperCase()}</p>
                  <p className="text-xs text-subtle">{formatCurrency(order.order_total)}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${badge}`}>
                  {order.status}
                </span>
              </div>

              <div className="mt-2 space-y-0.5 border-t border-card-border pt-2">
                {(order.items ?? []).map((item, idx) => (
                  <p key={`${item.item_id}-${idx}`} className="text-xs font-medium text-heading">
                    {item.item_name}
                    {item.variant ? ` (${item.variant})` : ""} x{item.quantity}
                  </p>
                ))}
              </div>

              <div className="mt-2 space-y-1.5 border-t border-card-border pt-2">
                <p className="truncate text-[11px] text-subtle">
                  {order.restaurant_service?.location?.address || "Delivery"} · {order.customer_phone || "no phone"}
                </p>

                {(order.status === "pending" || order.status === "confirmed") && (
                  <button
                    disabled={busy === order.order_id}
                    onClick={() => openPrep(order)}
                    className="w-full rounded-lg bg-heading px-2 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    Accept Order
                  </button>
                )}

                {order.status === "preparing" && (
                  <button
                    disabled={busy === order.order_id}
                    onClick={() => void run(order.order_id, () => orderApi.updateStatus(order.order_id, { status: "ready" }), "Order ready")}
                    className="w-full rounded-lg bg-green-600 px-2 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    Mark Ready
                  </button>
                )}

                {["pending", "confirmed", "preparing", "ready"].includes(order.status) && (
                  <button
                    disabled={busy === order.order_id}
                    onClick={() => reject(order)}
                    className="w-full rounded-lg border border-red-300 px-2 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject Order
                  </button>
                )}

                {!order.delivery_partner_id ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-subtle">No auto rider found — pick manually.</p>
                    <div className="flex gap-1.5">
                      <select
                        value={assignSel[order.order_id] ?? ""}
                        onChange={(e) => setAssignSel((p) => ({ ...p, [order.order_id]: e.target.value }))}
                        className="min-w-0 flex-1 rounded-lg border border-card-border bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">Rider…</option>
                        {partners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.is_available ? "" : " (off)"}
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={busy === order.order_id}
                        onClick={() => assign(order)}
                        className="shrink-0 rounded-lg bg-heading px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Assign
                      </button>
                    </div>
                  </div>
                ) : !order.delivery_accepted ? (
                  <p className="text-[11px] font-medium text-yellow-700">
                    Request sent to {riderName ?? "rider"}, waiting for accept…
                  </p>
                ) : (
                  <p className="text-[11px] font-medium text-heading">Rider: {riderName ?? "assigned"}</p>
                )}

                {order.delivery_partner_id && order.delivery_accepted && order.status === "ready" && (
                  <button
                    disabled={busy === order.order_id}
                    onClick={() => void run(order.order_id, () => orderApi.handoverDelivery(order.order_id), "Handed over to rider")}
                    className="w-full rounded-lg bg-green-600 px-2 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    Hand Over
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {prepOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPrepOrder(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-heading">Accept {prepOrder.order_id}?</h3>
            <p className="mt-1 text-sm text-subtle">How many minutes to be ready?</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[15, 20, 25, 30, 35].map((m) => (
                <button
                  key={m}
                  onClick={() => setPrepMins(String(m))}
                  className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
                    prepMins === String(m) ? "border-coral bg-coral text-white" : "border-card-border text-heading hover:bg-muted-bg"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="number"
                min={5}
                max={90}
                value={prepMins}
                onChange={(e) => setPrepMins(e.target.value)}
                className="w-full rounded-lg border border-card-border px-3 py-2 text-sm text-heading outline-none focus:border-coral"
                placeholder="Minutes (5-90)"
              />
              <span className="text-sm text-subtle">min</span>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setPrepOrder(null)}
                className="flex-1 rounded-lg border border-card-border px-4 py-2 text-sm font-medium text-heading transition-colors hover:bg-muted-bg"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmPrep()}
                className="flex-1 rounded-lg bg-coral px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-coral-hover"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
