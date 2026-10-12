import { useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { adminOrderApi } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";

export default function AdminOrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { data: order, isLoading } = useQuery({
    queryKey: ["admin-order", orderId],
    queryFn: () => adminOrderApi.getById(orderId!),
    enabled: !!orderId,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-12 text-subtle">
        <p>Order not found.</p>
        <button onClick={() => navigate(-1)} className="mt-2 text-coral underline">
          Back
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[
        { label: "Admin", to: "/admin" },
        { label: "Orders" },
        { label: order.order_id },
      ]} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border">
              <h3 className="text-sm font-semibold text-heading">Items</h3>
            </div>
            <div className="divide-y divide-card-border">
              {order.items.map((item, i) => (
                <div key={`${item.item_id}-${i}`} className="flex items-center justify-between px-5 py-3.5">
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
              <div className="flex items-center justify-between">
                <span className="text-sm text-subtle">Subtotal</span>
                <span className="text-sm font-medium text-heading">{formatCurrency(order.subtotal ?? order.order_total)}</span>
              </div>
              {(order.delivery_fee ?? 0) > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-subtle">Delivery Fee</span>
                  <span className="text-sm font-medium text-heading">{formatCurrency(order.delivery_fee ?? 0)}</span>
                </div>
              )}
              {(order.discount_amount ?? 0) > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-subtle">Discount (store)</span>
                  <span className="text-sm font-medium text-heading">-{formatCurrency(order.discount_amount ?? 0)}</span>
                </div>
              )}
              {(order.wallet_amount ?? 0) > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-subtle">Wallet (Sopzy)</span>
                  <span className="text-sm font-medium text-heading">-{formatCurrency(order.wallet_amount ?? 0)}</span>
                </div>
              )}
              {(order.coupon_amount ?? 0) > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-subtle">Coupon{order.coupon_code ? ` ${order.coupon_code}` : ""}</span>
                  <span className="text-sm font-medium text-heading">-{formatCurrency(order.coupon_amount ?? 0)}</span>
                </div>
              )}
              {(order.refunded_amount ?? 0) > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-subtle">Refunded</span>
                  <span className="text-sm font-medium text-heading">-{formatCurrency(order.refunded_amount ?? 0)}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-heading">Total</span>
                <span className="text-xl font-bold text-heading">{formatCurrency(order.order_total)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-card-border overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-card-border">
            <h3 className="text-sm font-semibold text-heading">Info</h3>
          </div>
          <div className="px-5 py-4 space-y-3 text-sm">
            <Row label="Order ID" value={order.order_id} />
            <Row label="Date" value={order.created_at ? formatDate(order.created_at) : "-"} />
            <Row label="Type" value={order.order_type} capitalize />
            <Row label="Status" value={order.status} capitalize />
            <Row label="Payment" value={`${order.payment_method ?? "-"} / ${order.payment_status}`} />
            {order.customer_phone && <Row label="Phone" value={order.customer_phone} />}
            {(order.rider_payout ?? 0) > 0 && <Row label="Rider payout" value={formatCurrency(order.rider_payout ?? 0)} />}
            {(order.sopzy_commission ?? 0) > 0 && <Row label="Sopzy cut" value={formatCurrency(order.sopzy_commission ?? 0)} />}
            {order.refund_reason && <Row label="Refund reason" value={order.refund_reason} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, capitalize }: { label: string; value: string; capitalize?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <span className="text-xs font-medium text-subtle shrink-0">{label}</span>
      <span className={`text-sm font-medium text-heading text-right ${capitalize ? "capitalize" : ""}`}>{value}</span>
    </div>
  );
}
