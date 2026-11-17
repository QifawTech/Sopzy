import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { connectOrderSocket, disconnectOrderSocket, onOrderEvent } from "@/lib/orderSocket";
import { orderApi } from "@/lib/api";
import {
  printReceipt,
  getConnectionMode,
  reconnectSerial,
  reconnectBluetooth,
  isWebSerialSupported,
  isWebBluetoothSupported,
} from "@/lib/printer";
import { buildEscPosReceipt, buildHtmlReceipt } from "@/lib/receipt";
import { getRole } from "@/lib/permissions";
import type { OrderEvent } from "@/lib/orderSocket";

// Single-printer boss. Admin system stays on + paired USB/BT.
// Captain on other device only sends Paid. This boss hears Paid via wire
// and prints. Cafe (Confirm Payment) + restaurant (Collect) both end as
// payment_updated paid, so both covered. No Print Agent app needed.
// Toggles per store (Account > Printer):
// - allow_captain_print ON = each device prints locally, boss skips payment
//   bills (still prints refunds, refund UI has no local print).
// - ask_before_print ON = boss never auto, toasts manual (collector asks
//   via confirm and suppresses via markPrinted when No).
const POS_PRINT_TYPES = new Set(["website", "pos", "captain_pos"]);

function getPrintFlags(): { allowCaptainPrint: boolean; askBeforePrint: boolean } {
  try {
    const raw = localStorage.getItem("store");
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      allowCaptainPrint: !!parsed?.allow_captain_print,
      askBeforePrint: !!parsed?.ask_before_print,
    };
  } catch {
    return { allowCaptainPrint: false, askBeforePrint: false };
  }
}

export function useOrderPrinter(): void {
  const processedOrders = useRef(new Set<string>());
  const printedRefund = useRef(new Map<string, number>());

  const buildReceipt = (order: OrderEvent["data"], orderId: string) => {
    const storeName = localStorage.getItem("store_name") || "Store";
    const gstin = (() => {
      try {
        return JSON.parse(localStorage.getItem("store") || "{}").gstin || "";
      } catch {
        return "";
      }
    })();
    return {
      storeName,
      orderId,
      items: order.items.map((item) => ({
        item_id: item.item_id,
        item_name: item.item_name,
        item_price: item.item_price,
        quantity: item.quantity,
        row_total: item.row_total,
        variant: item.variant,
        addons: item.addons,
      })),
      subtotal: order.subtotal,
      gstPercent: order.gst_percent,
      gstAmount: order.gst_amount,
      gstInclusive: order.gst_inclusive,
      gstExempt: order.gst_exempt,
      cgstAmount: order.cgst_amount,
      sgstAmount: order.sgst_amount,
      gstin,
      deliveryFee: order.delivery_fee,
      discountAmount: order.discount_amount ?? 0,
      freeDelivery: !!order.free_delivery_by_store,
      walletAmount: order.wallet_amount ?? 0,
      couponAmount: order.coupon_amount ?? 0,
      couponCode: order.coupon_code ?? "",
      total: order.order_total,
      date: new Date(order.created_at).toLocaleString("en-IN"),
      theatreService: order.theatre_service,
      customerMobile: order.customer_phone,
      paymentMethod: order.payment_method,
      cashAmount: order.cash_amount,
      upiAmount: order.upi_amount,
      isSplitPayment: order.is_split_payment,
      refundedAmount: order.refunded_amount ?? 0,
      refundItems: order.refund_items ?? [],
      refundReason: order.refund_reason ?? "",
    };
  };

  const printBill = async (order: OrderEvent["data"], orderId: string, label: string) => {
    if (getConnectionMode() === "browser") {
      toast.info(`Bill ${orderId} ${label} - print from Bill screen`);
      return;
    }
    try {
      const receiptData = buildReceipt(order, orderId);
      await printReceipt(buildEscPosReceipt(receiptData), buildHtmlReceipt(receiptData));
      orderApi.markPrinted(orderId).catch(() => {});
      toast.success(`Bill ${orderId} ${label} - printed`);
    } catch {
      toast.error(`Bill ${orderId} ${label} - printing failed`);
    }
  };

  useEffect(() => {
    // Boss only. Captain/KOT devices must not print - single printer lives
    // on admin system. They still see orders via useOrderQueue.
    if (getRole() !== "store_admin") return;

    const storeId = localStorage.getItem("store_id");
    const token = localStorage.getItem("access_token");
    if (!storeId || !token) return;

    // Silent auto needs live USB/BT link. Reconnect on open - pairing was
    // done once in Account > Printer. Browser dialog mode cannot auto
    // (Chrome blocks popup with no click), so boss needs USB/BT.
    const mode = getConnectionMode();
    if (mode === "serial" && isWebSerialSupported()) {
      reconnectSerial().catch(() => {});
    }
    if (mode === "bluetooth" && isWebBluetoothSupported()) {
      reconnectBluetooth().catch(() => {});
    }

    connectOrderSocket();

    const unsubscribe = onOrderEvent(async (event: OrderEvent) => {
      const order = event.data;
      const orderId = order.order_id || order._id;
      const refunded = order.refunded_amount ?? 0;
      const knownRefund = printedRefund.current.get(orderId) ?? 0;
      const { allowCaptainPrint, askBeforePrint } = getPrintFlags();

      // Refund = 2nd bill. Same order id, new money. Prints even if bill
      // done. Partial keeps paid, full sets cancelled + total 0. Both cafe
      // + restaurant end here as order_updated via refund endpoint.
      // Refund always auto (explicit Refund click already confirms).
      if (refunded > 0 && refunded > knownRefund) {
        if (!POS_PRINT_TYPES.has(order.order_type)) return;
        printedRefund.current.set(orderId, refunded);
        processedOrders.current.add(orderId);
        await printBill(order, orderId, `refund Rs.${refunded}`);
        return;
      }

      if (processedOrders.current.has(orderId)) return;

      // Another boss already printed this one.
      if (order.printed_at) {
        processedOrders.current.add(orderId);
        printedRefund.current.set(orderId, refunded);
        return;
      }

      const shouldPrint =
        (event.event === "new_order" && order.payment_status === "paid") ||
        (event.event === "payment_updated" && order.payment_status === "paid");

      if (!shouldPrint) return;

      if (!POS_PRINT_TYPES.has(order.order_type)) return;

      // Captain prints locally on his paired printer. Boss skips to avoid
      // double (two printers). Local marks printed, boss sees printed_at.
      if (allowCaptainPrint) return;

      // Ask mode: collector asks via confirm and suppresses via markPrinted
      // when No. Boss never auto, toasts manual to avoid surprise print.
      if (askBeforePrint) {
        processedOrders.current.add(orderId);
        printedRefund.current.set(orderId, refunded);
        toast.info(`Bill ${orderId} paid - print from Bill screen`);
        return;
      }

      processedOrders.current.add(orderId);
      printedRefund.current.set(orderId, refunded);
      await printBill(order, orderId, "paid");
    });

    return () => {
      unsubscribe();
      disconnectOrderSocket();
    };
  }, []);
}
