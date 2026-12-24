import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Banknote, Clock, CreditCard, Hash, Loader2, MapPin, Phone, Smartphone, Truck, User } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { LocationView } from "@/components/shop/LocationView";
import { franchiseAdminApi } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useFranchiseStore } from "./franchiseStoreContext";
import { franchiseErrorMessage } from "./helpers";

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

export default function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const store = useFranchiseStore();
  const location = useLocation();
  const pathIsApp = location.pathname.includes("/sopzy-orders");

  const { data: order, isLoading, error } = useQuery({
    queryKey: ["franchise-admin", "order", store._id, orderId],
    queryFn: () => franchiseAdminApi.getOrder(store._id, orderId!),
    enabled: !!orderId,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  const isAppOrder = order?.order_type === "app" || pathIsApp;
  const listPath = `/franchise-admin/stores/${store._id}/${isAppOrder ? "sopzy-orders" : "orders"}`;

  if (!order) {
    return (
      <div className="space-y-4">
        <Link to={listPath} className="inline-flex items-center gap-1.5 text-sm text-subtle hover:text-heading">
          <ArrowLeft size={15} /> Back to {isAppOrder ? "Sopzy Orders" : "Orders"}
        </Link>
        <div className="rounded-xl border border-card-border bg-white p-8 text-center text-sm text-subtle">
          {franchiseErrorMessage(error, "Order not found or you do not have access to it.")}
        </div>
      </div>
    );
  }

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
  const paymentLabel = order.is_split_payment
    ? "Cash + UPI"
    : order.payment_method === "upi"
      ? "UPI"
      : order.payment_method === "cash"
        ? "Cash"
        : order.payment_method || "-";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to={listPath} className="inline-flex items-center gap-1.5 text-sm text-subtle hover:text-heading">
            <ArrowLeft size={15} /> Back to {isAppOrder ? "Sopzy Orders" : "Orders"}
          </Link>
          <h1 className="text-2xl font-semibold text-heading mt-2">{order.order_id || order._id}</h1>
          <p className="text-sm text-subtle mt-0.5">Read-only order details</p>
        </div>
        <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${
          order.status === "cancelled" || order.status === "rejected"
            ? "bg-red-50 text-red-700"
            : order.status === "delivered" || order.status === "ready"
              ? "bg-green-50 text-green-700"
              : "bg-blue-50 text-blue-700"
        }`}>
          {order.status === "delivered" ? "Served" : order.status}
        </span>
      </div>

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
              {store.gstin && <p className="text-xs text-subtle">GSTIN: {store.gstin}</p>}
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
              <InfoRow icon={<Hash size={14} />} label="Order ID" value={order.order_id || order._id} />
              <InfoRow icon={<Clock size={14} />} label="Order Date" value={formatDate(order.order_date || order.created_at)} />
              <InfoRow
                icon={<Truck size={14} />}
                label="Order Type"
                value={order.order_type === "captain_pos" ? "Captain POS" : order.order_type === "app" ? "Sopzy" : order.order_type}
                capitalize
              />
              {order.payment_method && (
                <InfoRow icon={<CreditCard size={14} />} label="Payment Method" value={paymentLabel} />
              )}
              <InfoRow icon={<CreditCard size={14} />} label="Payment Status" value={order.payment_status} capitalize />
              {order.transaction_id && <InfoRow icon={<Hash size={14} />} label="Transaction ID" value={order.transaction_id} />}
              {order.is_split_payment && (
                <>
                  <InfoRow icon={<Banknote size={14} />} label="Cash Amount" value={formatCurrency(order.cash_amount || 0)} />
                  <InfoRow icon={<Smartphone size={14} />} label="UPI Amount" value={formatCurrency(order.upi_amount || 0)} />
                </>
              )}
              {!order.is_split_payment && order.payment_method === "cash" && order.cash_amount != null && order.payment_status === "paid" && (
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
