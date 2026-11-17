import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Eye, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency, formatDate } from "@/lib/utils";
import { deliveryApi, orderApi } from "@/lib/api";
import type { Order, PaymentMethod } from "@/types";

interface OrdersTableProps {
  orders: Order[];
  isRestaurant?: boolean;
  showStatus?: boolean;
  variant?: "pos" | "app";
  canDelete?: boolean;
  onDeleted?: () => void;
  quickServe?: boolean;
  onChanged?: () => void;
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

export function OrdersTable({ orders, isRestaurant, showStatus, variant, canDelete, onDeleted, quickServe, onChanged }: OrdersTableProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [assignSel, setAssignSel] = useState<Record<string, string>>({});
  const [prepOrder, setPrepOrder] = useState<Order | null>(null);
  const [prepMins, setPrepMins] = useState("20");
  const currentUserId = localStorage.getItem("user_id");

  useEffect(() => {
    if (!quickServe) return;
    deliveryApi.partners().then(setPartners).catch(() => {});
  }, [quickServe]);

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
    const key = prepOrder._id || prepOrder.order_id;
    setPrepOrder(null);
    setBusy(key);
    try {
      await orderApi.updateStatus(prepOrder.order_id, { status: "preparing", prep_minutes: mins });
      toast.success(`Order accepted — ready in ${mins} min`);
      onChanged?.();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not accept order");
    } finally {
      setBusy(null);
    }
  };

  const rejectOrder = async (order: Order) => {
    if (!window.confirm("Reject this order? Any paid amount will be recorded as refunded.")) return;
    const key = order._id || order.order_id;
    setBusy(key);
    try {
      await orderApi.rejectOrder(order.order_id);
      toast.success(`${order.order_id} rejected`);
      onChanged?.();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not reject order");
    } finally {
      setBusy(null);
    }
  };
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
                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                  {quickServe && (
                    <QuickServeActions
                      order={order}
                      busy={busy === (order._id || order.order_id)}
                      partners={partners}
                      picked={assignSel[order.order_id] || ""}
                      onPick={(id) => setAssignSel((p) => ({ ...p, [order.order_id]: id }))}
                      onAccept={() => openPrep(order)}
                      onReject={() => void rejectOrder(order)}
                      onAssign={() => {
                        const partnerId = assignSel[order.order_id];
                        if (!partnerId) {
                          toast.error("Pick a rider first");
                          return;
                        }
                        setBusy(order._id);
                        orderApi.assignDelivery(order.order_id, partnerId)
                          .then(() => { toast.success("Rider assigned"); setBusy(null); onChanged?.(); })
                          .catch(() => { toast.error("Could not assign rider"); setBusy(null); });
                      }}
                      onBusy={() => setBusy(order._id)}
                      onDone={() => { setBusy(null); onChanged?.(); }}
                      onFail={() => setBusy(null)}
                    />
                  )}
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
    </div>
  );
}

function QuickServeActions({ order, busy, partners, picked, onPick, onAccept, onReject, onAssign, onBusy, onDone, onFail }: {
  order: Order;
  busy: boolean;
  partners: { id: string; name: string }[];
  picked: string;
  onPick: (id: string) => void;
  onAccept: () => void;
  onReject: () => void;
  onAssign: () => void;
  onBusy: () => void;
  onDone: () => void;
  onFail: () => void;
}) {
  const run = async (fn: () => Promise<unknown>, success: string) => {
    onBusy();
    try {
      await fn();
      toast.success(success);
      onDone();
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail || "Could not update order");
      onFail();
    }
  };

  if (order.status === "pending" || order.status === "confirmed") {
    return (
      <span className="mr-1 inline-flex gap-1">
        <button
          disabled={busy}
          onClick={onAccept}
          className="inline-flex items-center gap-1 rounded-md bg-heading px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Accept
        </button>
        <button
          disabled={busy}
          onClick={onReject}
          className="rounded-md border border-red-300 px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          Reject
        </button>
      </span>
    );
  }
  if (order.status === "preparing") {
    return (
      <span className="mr-1 inline-flex gap-1">
        <button
          disabled={busy}
          onClick={() => run(() => orderApi.updateStatus(order.order_id, { status: "ready" }), "Marked ready")}
          className="inline-flex items-center gap-1 rounded-md bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Ready
        </button>
        <button
          disabled={busy}
          onClick={onReject}
          className="rounded-md border border-red-300 px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          Reject
        </button>
      </span>
    );
  }
  if (order.status === "ready") {
    if (!order.delivery_accepted) {
      return (
        <span className="mr-1 inline-flex items-center gap-1">
          <select
            value={picked}
            onChange={(e) => onPick(e.target.value)}
            className="rounded-md border border-card-border px-1.5 py-1.5 text-xs text-body"
          >
            <option value="">Assign rider</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button
            disabled={busy || !picked}
            onClick={onAssign}
            className="rounded-md border border-card-border px-2 py-1.5 text-xs font-medium text-heading disabled:opacity-50"
          >
            Assign
          </button>
          <button
            disabled={busy}
            onClick={onReject}
            className="rounded-md border border-red-300 px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Reject
          </button>
        </span>
      );
    }
    return (
      <span className="mr-1 inline-flex gap-1">
        <button
          disabled={busy}
          onClick={() => run(() => orderApi.handoverDelivery(order.order_id), "Handed over to rider")}
          className="inline-flex items-center gap-1 rounded-md bg-purple-600 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Hand Over
        </button>
        <button
          disabled={busy}
          onClick={onReject}
          className="rounded-md border border-red-300 px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          Reject
        </button>
      </span>
    );
  }
  return null;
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
