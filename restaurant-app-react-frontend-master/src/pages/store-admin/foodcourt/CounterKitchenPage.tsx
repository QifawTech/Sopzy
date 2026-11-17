import { useCallback, useEffect, useState } from "react";
import { Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, type FoodCourtAppOrder, type FoodCourtBill } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

function myId(): string {
  try {
    const raw = localStorage.getItem("store");
    const parsed = raw ? JSON.parse(raw) : null;
    return String(parsed?._id || parsed?.id || "");
  } catch {
    return "";
  }
}

export default function CounterKitchenPage() {
  const storeName = localStorage.getItem("store_name") || "Counter";
  const [bills, setBills] = useState<FoodCourtBill[]>([]);
  const [appOrders, setAppOrders] = useState<FoodCourtAppOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState("");
  const [busy, setBusy] = useState("");
  const [prepOrder, setPrepOrder] = useState<FoodCourtAppOrder | null>(null);
  const [prepMins, setPrepMins] = useState("20");

  const loadBills = useCallback((): void => {
    foodcourtApi.inbox()
      .then(setBills)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const loadAppOrders = useCallback((): void => {
    foodcourtApi.counterAppOrders()
      .then(setAppOrders)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadBills();
    loadAppOrders();
    const t = setInterval(() => {
      loadBills();
      loadAppOrders();
    }, 5000);
    return () => clearInterval(t);
  }, [loadBills, loadAppOrders]);

  const collect = async (id: string): Promise<void> => {
    setCollecting(id);
    try {
      await foodcourtApi.collect(id);
      toast.success("Handed over");
      loadBills();
    } catch {
      toast.error("Failed");
    } finally {
      setCollecting("");
    }
  };

  const openAccept = (order: FoodCourtAppOrder): void => {
    setPrepOrder(order);
    setPrepMins(order.prep_minutes ? String(order.prep_minutes) : "20");
  };

  const confirmAccept = async (): Promise<void> => {
    if (!prepOrder) return;
    const mins = Number(prepMins);
    if (!Number.isInteger(mins) || mins < 5 || mins > 90) {
      toast.error("Enter minutes from 5 to 90");
      return;
    }
    const order = prepOrder;
    setPrepOrder(null);
    setBusy(order.order_id);
    try {
      await foodcourtApi.counterAppOrderAccept(order.order_id, mins);
      toast.success(`Accepted — ready in ${mins} min`);
      loadAppOrders();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not accept order");
    } finally {
      setBusy("");
    }
  };

  const reject = async (order: FoodCourtAppOrder): Promise<void> => {
    if (!window.confirm("Reject your counter's items? Refunds will be recorded.")) return;
    setBusy(order.order_id);
    try {
      const result = await foodcourtApi.counterAppOrderReject(order.order_id);
      toast.success(result.full_refund ? "Order fully rejected and refunded" : "Your items were rejected and refunded");
      loadAppOrders();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not reject order");
    } finally {
      setBusy("");
    }
  };

  const markReady = async (order: FoodCourtAppOrder): Promise<void> => {
    setBusy(order.order_id);
    try {
      await foodcourtApi.counterAppOrderReady(order.order_id);
      toast.success("Items marked ready");
      loadAppOrders();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not update order");
    } finally {
      setBusy("");
    }
  };

  const me = myId();
  const live = bills.filter((b) =>
    b.lines.some((l) => l.store === me && !l.collected)
  );
  const liveAppOrders = appOrders.filter((o) => {
    if (["handed_over", "delivered", "cancelled", "rejected"].includes(o.status)) return false;
    return o.items.some((i) => i.status !== "rejected");
  });

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: storeName }, { label: "Live Orders" }]} />
      <h1 className="text-2xl font-semibold text-heading">
        Live Orders {(live.length + liveAppOrders.length) > 0 && <span className="text-coral">({live.length + liveAppOrders.length})</span>}
      </h1>

      {liveAppOrders.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-heading">Sopzy Orders ({liveAppOrders.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {liveAppOrders.map((order) => (
              <div key={order.id} className="p-5 bg-white rounded-2xl border-2 border-purple-200">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xl font-extrabold text-heading">{order.order_id}</p>
                      <span className="rounded-full bg-purple-50 px-2.5 py-1 text-xs font-medium capitalize text-purple-700">{order.status}</span>
                      {order.accepted && !order.ready && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">Accepted</span>}
                      {order.ready && <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">Packed</span>}
                    </div>
                    <p className="mt-1 text-xs text-subtle">
                      {order.created_at ? new Date(order.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                      {order.customer_phone ? ` · ${order.customer_phone}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-heading">{formatCurrency(order.my_total || 0)}</p>
                    <p className="text-xs capitalize text-subtle">{order.payment_status}</p>
                  </div>
                </div>

                <ul className="mt-3 space-y-1.5 border-t border-card-border pt-3">
                  {order.items.map((item) => (
                    <li key={`${item.item_id}-${item.variant || ""}`} className="flex justify-between gap-3 text-sm">
                      <span className={`text-body ${item.status === "rejected" ? "line-through text-subtle" : ""}`}>
                        {item.quantity} × {item.item_name}
                        {item.variant ? ` (${item.variant})` : ""}
                        {item.addons?.length ? ` + ${item.addons.map((a) => a.name).join(", ")}` : ""}
                        {item.status === "rejected" && (
                          <span className="ml-1.5 rounded-full bg-red-50 px-1.5 py-px text-[10px] font-semibold text-red-700">Rejected</span>
                        )}
                      </span>
                      <span className="text-subtle">{formatCurrency(item.row_total)}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  {order.prep_minutes ? <span className="mr-auto text-xs text-subtle">Ready in ~{order.prep_minutes} min</span> : null}
                  {order.ready ? (
                    <span className="text-xs font-medium text-green-700">Packed — waiting for hall pickup</span>
                  ) : (
                    <>
                      {!order.accepted ? (
                        <button
                          disabled={busy === order.order_id}
                          onClick={() => openAccept(order)}
                          className="rounded-md bg-heading px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                          Accept Items
                        </button>
                      ) : (
                        <button
                          disabled={busy === order.order_id}
                          onClick={() => void markReady(order)}
                          className="rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                          {busy === order.order_id ? "Saving..." : "Mark Items Ready"}
                        </button>
                      )}
                      <button
                        disabled={busy === order.order_id}
                        onClick={() => void reject(order)}
                        className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Reject Items
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-heading">Hall Tokens ({live.length})</h2>
        {live.length === 0 && (
          <p className="text-sm text-subtle text-center py-10">All clear. New tokens pop up here.</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {live.map((b) => (
            <div key={b.id} className="p-5 bg-white rounded-2xl border-2 border-coral/40">
              <p className="text-3xl font-extrabold text-heading">{b.token}</p>
              <div className="mt-3 space-y-2">
                {b.lines.filter((l) => l.store === me && !l.collected).map((l, i) => (
                  <div key={i} className="flex items-center gap-2 text-base">
                    <span className="font-bold text-heading">{l.quantity}x</span>
                    <span className="text-heading font-medium flex-1">{l.item_name}</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${l.serve_mode === "dine_in" ? "bg-orange-100 text-orange-700" : "bg-amber-100 text-amber-700"}`}>
                      {l.serve_mode === "dine_in" ? "DINE-IN" : "TAKEAWAY"}
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => collect(b.id)}
                disabled={collecting === b.id}
                className="mt-4 w-full py-3 bg-coral text-white font-bold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {collecting === b.id ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                Handover
              </button>
            </div>
          ))}
        </div>
      </div>

      {prepOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPrepOrder(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-heading">Accept {prepOrder.order_id}?</h3>
            <p className="mt-1 text-sm text-subtle">How many minutes for your counter's items?</p>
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
                onClick={() => void confirmAccept()}
                disabled={busy === prepOrder.order_id}
                className="flex-1 rounded-lg bg-coral px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-coral-hover disabled:opacity-50"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
