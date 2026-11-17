import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, CreditCard, Clock, User, Phone, MapPin, Hash, Truck, Footprints, Clapperboard, Armchair, UtensilsCrossed, Banknote, Smartphone } from "lucide-react";
import { orderApi } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import { isRestaurantStore } from "@/lib/storeType";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { LocationView } from "@/components/shop/LocationView";
import type { Order, PaymentMethod } from "@/types";

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const storeId = localStorage.getItem("store_id") || "";
  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showRefund, setShowRefund] = useState(false);
  const [refundQty, setRefundQty] = useState<Record<string, number>>({});
  const [refundReason, setRefundReason] = useState("Spoiled");
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundError, setRefundError] = useState("");

  useEffect(() => {
    if (!storeId || !id) return;
    orderApi.getAdminOrderDetail(storeId, id).then(setOrder).catch(() => setOrder(null)).finally(() => setIsLoading(false));
  }, [storeId, id]);

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  if (!order) return <div className="text-center py-12 text-subtle">Order not found</div>;

  const gstAmount = order.gst_amount ?? 0;
  const deliveryFee = order.delivery_fee ?? 0;
  const gstShown = gstAmount > 0;
  const netSubtotal = order.gst_inclusive
    ? (order.subtotal ?? order.order_total) - gstAmount
    : (order.subtotal ?? order.order_total);
  const cgstAmount = order.cgst_amount ?? gstAmount / 2;
  const sgstAmount = order.sgst_amount ?? gstAmount - cgstAmount;
  const gstExempt = !!order.gst_exempt;
  const showBreakdown = gstShown || deliveryFee > 0 || gstExempt;
  const gstin = (() => {
    try {
      return JSON.parse(localStorage.getItem("store") || "{}").gstin || "";
    } catch {
      return "";
    }
  })();
  const canRefund = order.payment_status === "paid" && !["cancelled", "rejected"].includes(order.status);

  const refundKey = (itemId: string, variant?: string | null) => `${itemId}|${variant ?? ""}`;
  const alreadyMap: Record<string, number> = {};
  for (const r of order.refund_items ?? []) {
    const k = refundKey(r.item_id, r.variant);
    alreadyMap[k] = (alreadyMap[k] ?? 0) + r.quantity;
  }
  // One row per dish + variant. Same logic as backend take.
  const refundGroups = (() => {
    const map = new Map<string, { item_id: string; variant?: string | null; item_name: string; rows: { price: number; qty: number }[] }>();
    for (const it of order.items) {
      const k = refundKey(it.item_id, it.variant);
      const g = map.get(k) ?? { item_id: it.item_id, variant: it.variant ?? null, item_name: it.item_name, rows: [] };
      g.rows.push({ price: it.item_price, qty: it.quantity });
      map.set(k, g);
    }
    return [...map.values()].map((g) => {
      const ordered = g.rows.reduce((s, r) => s + r.qty, 0);
      const max = Math.max(0, ordered - (alreadyMap[refundKey(g.item_id, g.variant)] ?? 0));
      let need = refundQty[refundKey(g.item_id, g.variant)] ?? 0;
      let total = 0;
      for (const r of g.rows) {
        if (need <= 0) break;
        const take = Math.min(need, r.qty);
        total += r.price * take;
        need -= take;
      }
      return { ...g, ordered, max, total };
    });
  })();
  const refundTotal = refundGroups.reduce((s, g) => s + g.total, 0);
  const refundCount = Object.values(refundQty).reduce((s, n) => s + (n ?? 0), 0);

  const handleRefund = async () => {
    if (!id || refundCount === 0 || refundReason.trim().length < 3 || isRefunding) return;
    setIsRefunding(true);
    setRefundError("");
    try {
      const lines = refundGroups
        .filter((g) => (refundQty[refundKey(g.item_id, g.variant)] ?? 0) > 0)
        .map((g) => ({ item_id: g.item_id, variant: g.variant ?? null, quantity: refundQty[refundKey(g.item_id, g.variant)] ?? 0 }));
      const updated = await orderApi.refundOrder(id, { lines, reason: refundReason.trim() });
      setOrder(updated);
      setShowRefund(false);
      setRefundQty({});
      toast.success(`Refunded ${formatCurrency(refundTotal)}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Refund failed";
      setRefundError(msg);
      toast.error(msg);
    } finally {
      setIsRefunding(false);
    }
  };

  return (
    <div className="space-y-6 mx-auto">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Orders", path: "/store-admin/orders" }, { label: order.order_id }]} />

      {/* <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-card-border p-3.5">
          <div className="flex items-center gap-2 mb-1.5">
            <Package size={14} className="text-subtle" />
            <span className="text-xs font-medium text-subtle">Items</span>
          </div>
          <p className="text-lg font-semibold text-heading">{itemCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-card-border p-3.5">
          <div className="flex items-center gap-2 mb-1.5">
            <CreditCard size={14} className="text-subtle" />
            <span className="text-xs font-medium text-subtle">Order Amount</span>
          </div>
          <p className="text-lg font-semibold text-heading">{formatCurrency(order.order_total)}</p>
        </div>
        <div className="bg-white rounded-xl border border-card-border p-3.5">
          <div className="flex items-center gap-2 mb-1.5">
            <Truck size={14} className="text-subtle" />
            <span className="text-xs font-medium text-subtle">Order Type</span>
          </div>
          <p className="text-lg font-semibold text-heading capitalize">{order.order_type}</p>
        </div>
        <div className="bg-white rounded-xl border border-card-border p-3.5">
          <div className="flex items-center gap-2 mb-1.5">
            <CalendarDays size={14} className="text-subtle" />
            <span className="text-xs font-medium text-subtle">Order Date</span>
          </div>
          <p className="text-sm font-semibold text-heading">{formatDate(order.order_date || order.created_at)}</p>
        </div>
      </div> */}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border">
              <h3 className="text-sm font-semibold text-heading">Ordered Items</h3>
            </div>
            <div className="divide-y divide-card-border">
              {order.items.map((item, index) => (
                <div key={item.item_id + index} className="flex items-center justify-between px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                      <span className="text-xs font-bold text-subtle">{item.quantity}x</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-heading truncate">{item.item_name}</p>
                      {(item.variant || (item.addons?.length ?? 0) > 0) && (
                        <p className="text-xs text-subtle truncate">
                          {[item.variant, (item.addons ?? []).map((a) => a.name).join(", ")].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      <p className="text-xs text-subtle">{formatCurrency(item.item_price)} each</p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-heading ml-3">{formatCurrency(item.row_total)}</p>
                </div>
              ))}
            </div>
            <div className="px-5 py-4 border-t border-card-border bg-muted-bg/50 space-y-2">
              {showBreakdown && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-subtle">Subtotal</span>
                    <span className="text-sm font-medium text-heading">{formatCurrency(netSubtotal)}</span>
                  </div>
                  {gstShown && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-sm text-subtle">{order.gst_inclusive ? "Incl. CGST" : "CGST"} ({(order.gst_percent ?? 0) / 2}%)</span>
                        <span className="text-sm font-medium text-heading">{formatCurrency(cgstAmount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-subtle">{order.gst_inclusive ? "Incl. SGST" : "SGST"} ({(order.gst_percent ?? 0) / 2}%)</span>
                        <span className="text-sm font-medium text-heading">{formatCurrency(sgstAmount)}</span>
                      </div>
                    </>
                  )}
                  {gstExempt && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-subtle">GST</span>
                      <span className="text-sm font-medium text-heading">Exempt</span>
                    </div>
                  )}
                  {deliveryFee > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-subtle">Delivery Fee</span>
                      <span className="text-sm font-medium text-heading">{formatCurrency(deliveryFee)}</span>
                    </div>
                  )}
                </>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-heading">Grand Total</span>
                <span className="text-xl font-bold text-heading">{formatCurrency(order.order_total)}</span>
              </div>
              {gstin && <p className="text-xs text-subtle">GSTIN: {gstin}</p>}
            </div>
          </div>

          {order.restaurant_service?.method === "delivery" && order.restaurant_service.location && (
            <div className="bg-white rounded-xl border border-card-border overflow-hidden">
              <div className="px-5 py-4 border-b border-card-border">
                <h3 className="text-sm font-semibold text-heading">Delivery Location</h3>
              </div>
              <div className="p-4">
                <LocationView location={order.restaurant_service.location} />
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border">
              <h3 className="text-sm font-semibold text-heading">Order Info</h3>
            </div>
            <div className="px-5 py-4 space-y-3">
              <InfoRow icon={<Hash size={14} />} label="Order ID" value={order.order_id} />
              <InfoRow icon={<Clock size={14} />} label="Order Date" value={formatDate(order.order_date || order.created_at)} />
              <InfoRow icon={<Truck size={14} />} label="Order Type" value={order.order_type === "captain_pos" ? "Captain POS" : order.order_type} capitalize />
              {order.theatre_service && (
                <InfoRow
                  icon={<Footprints size={14} />}
                  label="Service"
                  value={order.theatre_service.service === "deliver" ? "Deliver to Seat" : "Self Pickup"}
                />
              )}
              {order.theatre_service?.service === "deliver" && order.theatre_service.screen && (
                <InfoRow icon={<Clapperboard size={14} />} label="Screen" value={order.theatre_service.screen} />
              )}
              {order.theatre_service?.service === "deliver" && order.theatre_service.seat_number && (
                <InfoRow icon={<Armchair size={14} />} label="Seat Number" value={order.theatre_service.seat_number} />
              )}
              {order.restaurant_service?.method === "dine_in" && order.restaurant_service.table_number && (
                <InfoRow icon={<Hash size={14} />} label="Table Number" value={order.restaurant_service.table_number} />
              )}
              {order.payment_method && (
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-subtle shrink-0">
                    <CreditCard size={14} />
                    <span className="text-xs font-medium">Payment Method</span>
                  </div>
                  {isRestaurantStore() && order.payment_status !== "paid" ? (
                    <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-500">–</span>
                  ) : (
                    <PaymentMethodBadge method={order.payment_method} />
                  )}
                </div>
              )}
              {/* <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-subtle shrink-0">
                  <CreditCard size={14} />
                  <span className="text-xs font-medium">Payment Status</span>
                </div>
                <span className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${order.payment_status === "paid" ? "bg-green-50 text-green-700" : order.payment_status === "refunded" ? "bg-gray-100 text-gray-700" : "bg-yellow-50 text-yellow-700"}`}>
                  {order.payment_status}
                </span>
              </div> */}
              {order.transaction_id && <InfoRow icon={<Hash size={14} />} label="Transaction ID" value={order.transaction_id} />}
              {order.is_split_payment && (
                <>
                  <InfoRow icon={<Banknote size={14} />} label="Cash Amount" value={formatCurrency(order.cash_amount || 0)} />
                  <InfoRow icon={<Smartphone size={14} />} label="UPI Amount" value={formatCurrency(order.upi_amount || 0)} />
                </>
              )}
              {!order.is_split_payment && order.payment_method === "cash" && order.cash_amount != null && (isRestaurantStore() ? order.payment_status === "paid" : true) && (
                <>
                  <InfoRow icon={<Banknote size={14} />} label="Cash Tendered" value={formatCurrency(order.amount_collected ?? order.cash_amount)} />
                  {(order.balance_returned ?? 0) > 0 && (
                    <InfoRow icon={<Banknote size={14} />} label="Balance Returned" value={formatCurrency(order.balance_returned ?? 0)} />
                  )}
                </>
              )}
              {!order.is_split_payment && order.payment_method === "upi" && order.upi_amount != null && (
                <InfoRow icon={<Smartphone size={14} />} label="UPI Amount" value={formatCurrency(order.upi_amount)} />
              )}
              {order.customer_name && <InfoRow icon={<User size={14} />} label="Customer" value={order.customer_name} />}
              {order.customer_phone && <InfoRow icon={<Phone size={14} />} label="Phone" value={order.customer_phone} />}
              {order.customer_address && <InfoRow icon={<MapPin size={14} />} label="Address" value={order.customer_address} />}
              {(order.discount_amount ?? 0) > 0 && (
                <InfoRow icon={<Banknote size={14} />} label="Discount (store)" value={`-${formatCurrency(order.discount_amount ?? 0)}`} />
              )}
              {(order.wallet_amount ?? 0) > 0 && (
                <InfoRow icon={<Banknote size={14} />} label="Wallet (Sopzy)" value={`-${formatCurrency(order.wallet_amount ?? 0)}`} />
              )}
              {(order.coupon_amount ?? 0) > 0 && (
                <InfoRow icon={<Banknote size={14} />} label={`Coupon (store)${order.coupon_code ? ` ${order.coupon_code}` : ""}`} value={`-${formatCurrency(order.coupon_amount ?? 0)}`} />
              )}
              {order.free_delivery_by_store && (
                <InfoRow icon={<Hash size={14} />} label="Delivery" value={`FREE (store bears ${formatCurrency(order.delivery_fee ?? 0)})`} />
              )}
              {(order.refunded_amount ?? 0) > 0 && (
                <>
                  <InfoRow icon={<Banknote size={14} />} label="Refunded" value={`-${formatCurrency(order.refunded_amount ?? 0)}`} />
                  {order.refund_reason && <InfoRow icon={<Hash size={14} />} label="Refund Reason" value={order.refund_reason} />}
                </>
              )}
              {canRefund && (
                <button
                  onClick={() => { setShowRefund(true); setRefundError(""); }}
                  className="w-full mt-1 px-4 py-2.5 text-sm font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
                >
                  Cancel / Refund items
                </button>
              )}
            </div>
          </div>

        </div>
      </div>

      {showRefund && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border">
              <h3 className="text-sm font-semibold text-heading">Return dishes</h3>
              <p className="text-xs text-subtle mt-0.5">Return total: {formatCurrency(refundTotal)}</p>
            </div>
            <div className="px-5 py-4 space-y-3 max-h-[60vh] overflow-y-auto">
              {refundGroups.map((g) => {
                const k = refundKey(g.item_id, g.variant);
                const qty = refundQty[k] ?? 0;
                return (
                  <div key={k} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-heading truncate">{g.item_name}{g.variant ? ` (${g.variant})` : ""}</p>
                      <p className="text-xs text-subtle">Max {g.max} returnable</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setRefundQty((p) => ({ ...p, [k]: Math.max(0, (p[k] ?? 0) - 1) }))}
                        disabled={qty <= 0}
                        className="w-8 h-8 rounded-lg border border-card-border text-heading disabled:opacity-40"
                      >
                        -
                      </button>
                      <span className="w-6 text-center text-sm font-semibold text-heading">{qty}</span>
                      <button
                        onClick={() => setRefundQty((p) => ({ ...p, [k]: Math.min(g.max, (p[k] ?? 0) + 1) }))}
                        disabled={qty >= g.max}
                        className="w-8 h-8 rounded-lg border border-card-border text-heading disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="flex flex-wrap gap-2">
                {["Spoiled", "Wrong item", "Late", "Other"].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRefundReason(r)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${refundReason === r ? "bg-heading text-white border-heading" : "border-card-border text-heading hover:bg-muted-bg"}`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason (min 3 letters)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-card-border text-heading"
              />
              {refundError && <p className="text-xs text-red-600">{refundError}</p>}
            </div>
            <div className="px-5 py-4 border-t border-card-border flex gap-2">
              <button
                onClick={() => setShowRefund(false)}
                disabled={isRefunding}
                className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50"
              >
                Back
              </button>
              <button
                onClick={handleRefund}
                disabled={isRefunding || refundCount === 0 || refundReason.trim().length < 3}
                className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isRefunding && <Loader2 size={14} className="animate-spin" />}
                Refund {formatCurrency(refundTotal)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const paymentMethodStyles: Record<PaymentMethod, string> = {
  cash: "bg-yellow-50 text-yellow-700",
  upi: "bg-purple-50 text-purple-700",
};

function PaymentMethodBadge({ method }: { method: PaymentMethod }) {
  const label = method === "split" ? "Cash + UPI" : method;
  return (
    <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${paymentMethodStyles[method === "split" ? "cash" : method] || "bg-gray-100 text-gray-700"}`}>
      {label}
    </span>
  );
}

function InfoRow({ icon, label, value, capitalize }: { icon: React.ReactNode; label: string; value: string; capitalize?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2 text-subtle shrink-0">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <span className={`text-sm font-medium text-heading text-right ${capitalize ? "capitalize" : ""}`}>{value}</span>
    </div>
  );
}
