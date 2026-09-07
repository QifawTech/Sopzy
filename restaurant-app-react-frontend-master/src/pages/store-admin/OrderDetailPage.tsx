import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { Loader2, CreditCard, Clock, User, Phone, MapPin, Hash, Truck, Footprints, Clapperboard, Armchair, UtensilsCrossed, Banknote, Smartphone } from "lucide-react";
import { orderApi } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { LocationView } from "@/components/shop/LocationView";
import type { Order, PaymentMethod } from "@/types";

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const storeId = localStorage.getItem("store_id") || "";
  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!storeId || !id) return;
    orderApi.getAdminOrderDetail(storeId, id).then(setOrder).catch(() => setOrder(null)).finally(() => setIsLoading(false));
  }, [storeId, id]);

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  if (!order) return <div className="text-center py-12 text-subtle">Order not found</div>;

  const gstAmount = order.gst_amount ?? 0;
  const deliveryFee = order.delivery_fee ?? 0;
  const gstAdds = gstAmount > 0 && !order.gst_inclusive;
  const showBreakdown = gstAdds || deliveryFee > 0;
  const inclGstNote = gstAmount > 0 && !!order.gst_inclusive;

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
                    <span className="text-sm font-medium text-heading">{formatCurrency(order.subtotal ?? order.order_total)}</span>
                  </div>
                  {gstAdds && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-subtle">GST ({order.gst_percent ?? 0}%)</span>
                      <span className="text-sm font-medium text-heading">{formatCurrency(gstAmount)}</span>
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
              {inclGstNote && (
                <p className="text-xs text-subtle">Incl. GST ({order.gst_percent ?? 0}%): {formatCurrency(gstAmount)}</p>
              )}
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
                  <PaymentMethodBadge method={order.payment_method} />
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
              {!order.is_split_payment && order.payment_method === "cash" && order.cash_amount != null && (
                <InfoRow icon={<Banknote size={14} />} label="Cash Amount" value={formatCurrency(order.cash_amount)} />
              )}
              {!order.is_split_payment && order.payment_method === "upi" && order.upi_amount != null && (
                <InfoRow icon={<Smartphone size={14} />} label="UPI Amount" value={formatCurrency(order.upi_amount)} />
              )}
              {order.customer_name && <InfoRow icon={<User size={14} />} label="Customer" value={order.customer_name} />}
              {order.customer_phone && <InfoRow icon={<Phone size={14} />} label="Phone" value={order.customer_phone} />}
              {order.customer_address && <InfoRow icon={<MapPin size={14} />} label="Address" value={order.customer_address} />}
            </div>
          </div>

        </div>
      </div>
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
