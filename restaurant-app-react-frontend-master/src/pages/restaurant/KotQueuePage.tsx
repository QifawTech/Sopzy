import { useState } from "react";
import { Loader2, Check, X, ChefHat, Clock, Phone, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { useOrderQueue } from "@/hooks/useOrderQueue";
import { useUpdateOrderStatus } from "@/lib/queries";
import { orderApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { Order, OrderStatus, RestaurantService } from "@/types";

const orderKey = (order: Order): string => order.order_id || order._id;

function activeLines(lines: Order["items"]): Order["items"] {
  return lines.filter((i) => (i.status ?? "active") !== "rejected");
}

function rejectedLines(lines: Order["items"]): Order["items"] {
  return lines.filter((i) => (i.status ?? "active") === "rejected");
}

function beep(): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // audio not available — toast is enough
  }
}

function methodLabel(service?: RestaurantService): string {
  if (!service) return "Order";
  if (service.method === "dine_in") return service.table_number ? `Dine-in · Table ${service.table_number}` : "Dine-in";
  if (service.method === "takeaway") return "Takeaway";
  return "Delivery";
}

function timeAgo(iso?: string): string {
  if (!iso) return "";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins === 1) return "1 min ago";
  if (mins < 60) return `${mins} mins ago`;
  const hrs = Math.floor(mins / 60);
  return hrs === 1 ? "1 hr ago" : `${hrs} hrs ago`;
}

interface ColumnConfig {
  key: string;
  title: string;
  statuses: OrderStatus[];
  accent: string;
}

const COLUMNS: ColumnConfig[] = [
  { key: "new", title: "New", statuses: ["pending", "confirmed"], accent: "text-yellow-700" },
  { key: "preparing", title: "Preparing", statuses: ["preparing"], accent: "text-purple-700" },
  { key: "ready", title: "Ready", statuses: ["ready"], accent: "text-green-700" },
];

export default function KotQueuePage() {
  const { orders, applyOrder, isLoading } = useOrderQueue({
    onNewOrder: (order) => {
      beep();
      toast.info(`New order ${orderKey(order)}`);
    },
    onUpdatedOrder: (order, prev) => {
      if (!prev) return;
      const maxBatch = (lines: Order["items"]): number =>
        Math.max(...activeLines(lines).map((i) => i.added_batch ?? 1), 1);
      const incoming = maxBatch(order.items);
      if (incoming > maxBatch(prev.items)) {
        beep();
        toast.info(`New items for ${methodLabel(order.restaurant_service)} (KOT #${incoming})`);
      }
    },
  });
  const updateStatus = useUpdateOrderStatus();
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [prepOrder, setPrepOrder] = useState<Order | null>(null);
  const [prepMins, setPrepMins] = useState<string>("20");

  const setBusy = (id: string, busy: boolean): void => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const transition = async (order: Order, status: OrderStatus, prepMinutes?: number): Promise<void> => {
    const id = orderKey(order);
    setBusy(id, true);
    // Optimistically move the card now — keep the same order object so the merge
    // matches by id, and don't depend on the PATCH response shape.
    applyOrder({ ...order, status, ...(prepMinutes !== undefined ? { prep_minutes: prepMinutes } : {}) });
    try {
      await updateStatus.mutateAsync({ orderId: id, data: { status, ...(prepMinutes !== undefined ? { prep_minutes: prepMinutes } : {}) } });
    } catch {
      applyOrder(order); // revert
      toast.error("Failed to update order");
    } finally {
      setBusy(id, false);
    }
  };

  const openPrepDialog = (order: Order): void => {
    setPrepOrder(order);
    setPrepMins(order.prep_minutes ? String(order.prep_minutes) : "20");
  };

  const confirmPrepAccept = async (): Promise<void> => {
    if (!prepOrder) return;
    const mins = Number(prepMins);
    if (!Number.isInteger(mins) || mins < 5 || mins > 90) {
      toast.error("Enter minutes from 5 to 90");
      return;
    }
    const order = prepOrder;
    setPrepOrder(null);
    await transition(order, "preparing", mins);
  };

  const rejectBatch = async (order: Order, batch: number): Promise<void> => {
    const id = orderKey(order);
    setBusy(id, true);
    try {
      await orderApi.removeBatch(id, batch);
      // Backend keeps rejected lines at Rs. 0 and restores prior status.
      // Mirror it locally; the 5s refetch converges to the same state.
      const marked = order.items.map((i) =>
        (i.added_batch ?? 1) === batch ? { ...i, status: "rejected", row_total: 0 } : i
      );
      applyOrder({ ...order, items: marked });
      toast.success(`KOT #${batch} rejected`);
    } catch {
      toast.error("Failed to reject items");
    } finally {
      setBusy(id, false);
    }
  };

  if (isLoading && orders.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Kitchen" }]} />
      <div>
        <h1 className="text-2xl font-semibold text-heading">Kitchen</h1>
        <p className="text-sm text-subtle mt-1">Accept, prepare, and mark orders ready. New orders appear live.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {COLUMNS.map((column) => {
          const columnOrders = orders
            .filter((o) => column.statuses.includes(o.status))
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          return (
            <div key={column.key} className="bg-muted-bg/50 rounded-xl border border-card-border">
              <div className="flex items-center justify-between px-4 py-3 border-b border-card-border">
                <span className={`text-sm font-semibold ${column.accent}`}>{column.title}</span>
                <span className="text-xs font-medium text-subtle bg-white rounded-full px-2 py-0.5 border border-card-border">
                  {columnOrders.length}
                </span>
              </div>
              <div className="p-3 space-y-3 min-h-[120px]">
                {columnOrders.length === 0 ? (
                  <p className="text-center text-xs text-subtle py-6">No orders</p>
                ) : (
                  columnOrders.map((order) => {
                    const id = orderKey(order);
                    const busy = busyIds.has(id);
                    const maxBatch = Math.max(...activeLines(order.items).map((i) => i.added_batch ?? 1), 1);
                    return (
                      <div key={id} className="bg-white rounded-lg border border-card-border p-3">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-sm font-semibold text-heading">{id}</span>
                          <span className="text-sm font-semibold text-heading">{formatCurrency(order.order_total)}</span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap mb-2">
                          <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-muted-bg text-heading">
                            {methodLabel(order.restaurant_service)}
                          </span>
                          <span className="flex items-center gap-1 text-xs text-subtle">
                            <Clock size={12} /> {timeAgo(order.created_at)}
                          </span>
                          {order.prep_minutes ? (
                            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-purple-100 text-purple-800">
                              ~{order.prep_minutes} min
                            </span>
                          ) : null}
                        </div>
                        <ul className="space-y-1 mb-2">
                          {order.items.map((item, idx) => {
                            const batch = item.added_batch ?? 1;
                            const isRejected = (item.status ?? "active") === "rejected";
                            const servedLine = !isRejected && batch < maxBatch;
                            return (
                            <li key={item.item_id + idx}>
                              <div className="flex justify-between text-xs text-heading">
                                <span className={`truncate pr-2 ${servedLine || isRejected ? "text-subtle" : ""}`}>
                                  <span className={isRejected ? "line-through" : ""}>
                                    {item.item_name}
                                  </span>
                                  {isRejected ? (
                                    <span className="ml-1.5 px-1.5 py-px text-[10px] font-semibold rounded-full bg-red-50 text-red-700">
                                      Rejected
                                    </span>
                                  ) : servedLine ? (
                                    <span className="ml-1.5 px-1.5 py-px text-[10px] font-semibold rounded-full bg-gray-200 text-gray-600">
                                      Served
                                    </span>
                                  ) : maxBatch > 1 ? (
                                    <span className="ml-1.5 px-1.5 py-px text-[10px] font-semibold rounded-full bg-coral/10 text-coral">
                                      KOT #{batch}
                                    </span>
                                  ) : null}
                                </span>
                                <span className="text-subtle shrink-0">× {item.quantity}</span>
                              </div>
                              {(item.variant || (item.addons?.length ?? 0) > 0) && (
                                <p className="text-[11px] text-subtle truncate">
                                  {[item.variant, (item.addons ?? []).map((a) => a.name).join(", ")].filter(Boolean).join(" · ")}
                                </p>
                              )}
                            </li>
                            );
                          })}
                        </ul>
                        {order.customer_phone && (
                          <p className="flex items-center gap-1 text-xs text-subtle mb-2">
                            <Phone size={12} /> {order.customer_phone}
                          </p>
                        )}
                        {order.restaurant_service?.method === "delivery" && order.restaurant_service.location?.address && (
                          <p className="flex items-start gap-1 text-xs text-subtle mb-2">
                            <MapPin size={12} className="shrink-0 mt-0.5" /> {order.restaurant_service.location.address}
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          {column.key === "new" && (
                            <>
                              <button
                                onClick={() => openPrepDialog(order)}
                                disabled={busy}
                                className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-coral text-white hover:bg-coral-hover transition-colors disabled:opacity-50"
                              >
                                {busy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Accept
                              </button>
                              {Math.max(...activeLines(order.items).map((i) => i.added_batch ?? 1), 1) > 1 ? (
                                <button
                                  onClick={() => rejectBatch(order, Math.max(...activeLines(order.items).map((i) => i.added_batch ?? 1), 1))}
                                  disabled={busy}
                                  className="flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-danger/30 text-danger hover:bg-red-50 transition-colors disabled:opacity-50"
                                >
                                  <X size={12} /> Reject new
                                </button>
                              ) : (
                                <button
                                  onClick={() => transition(order, "rejected")}
                                  disabled={busy}
                                  className="flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-danger/30 text-danger hover:bg-red-50 transition-colors disabled:opacity-50"
                                >
                                  <X size={12} /> Reject
                                </button>
                              )}
                            </>
                          )}
                          {column.key === "preparing" && (
                            <button
                              onClick={() => transition(order, "ready")}
                              disabled={busy}
                              className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-coral text-white hover:bg-coral-hover transition-colors disabled:opacity-50"
                            >
                              {busy ? <Loader2 size={12} className="animate-spin" /> : <ChefHat size={12} />} Mark Ready
                            </button>
                          )}
                          {column.key === "ready" && (
                            order.restaurant_service ? (
                              <p className="flex-1 text-center px-3 py-1.5 text-xs text-subtle">
                                Waiting for captain to serve
                              </p>
                            ) : (
                              <button
                                onClick={() => transition(order, "delivered")}
                                disabled={busy}
                                className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors disabled:opacity-50"
                              >
                                {busy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Served
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
      {prepOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPrepOrder(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-heading">Accept {orderKey(prepOrder)}?</h3>
            <p className="mt-1 text-sm text-subtle">How many minutes to be ready? Tap a chip or type below. One value.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[15, 20, 25, 30, 35].map((m) => (
                <button
                  key={m}
                  onClick={() => setPrepMins(String(m))}
                  className={`px-3 py-1.5 text-sm font-semibold rounded-full border transition-colors ${
                    prepMins === String(m)
                      ? "bg-coral text-white border-coral"
                      : "border-card-border text-heading hover:bg-muted-bg"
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
                className="flex-1 rounded-lg border border-card-border px-3 py-2 text-sm font-medium text-heading hover:bg-muted-bg"
              >
                Cancel
              </button>
              <button
                onClick={confirmPrepAccept}
                className="flex-1 rounded-lg bg-coral px-3 py-2 text-sm font-medium text-white hover:bg-coral-hover"
              >
                Confirm Accept
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
