import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { connectOrderSocket, disconnectOrderSocket, onOrderEvent } from "@/lib/orderSocket";
import { printReceipt } from "@/lib/printer";
import { buildEscPosReceipt, buildHtmlReceipt } from "@/lib/receipt";
import type { OrderEvent } from "@/lib/orderSocket";

export function useOrderPrinter(): void {
  const processedOrders = useRef(new Set<string>());

  useEffect(() => {
    const storeId = localStorage.getItem("store_id");
    const token = localStorage.getItem("access_token");
    if (!storeId || !token) return;

    connectOrderSocket();

    const unsubscribe = onOrderEvent(async (event: OrderEvent) => {
      const order = event.data;
      const orderId = order.order_id || order._id;

      if (processedOrders.current.has(orderId)) return;

      const shouldPrint =
        (event.event === "new_order" && order.payment_method === "cash") ||
        (event.event === "payment_updated" && order.payment_status === "paid");

      if (!shouldPrint) return;

      if (order.order_type !== "website") return;

      processedOrders.current.add(orderId);

      const storeName = localStorage.getItem("store_name") || "Store";
      const receiptData = {
        storeName,
        orderId,
        items: order.items.map((item) => ({
          item_id: item.item_id,
          item_name: item.item_name,
          item_price: item.item_price,
          quantity: item.quantity,
          row_total: item.row_total,
        })),
        subtotal: order.subtotal,
        gstPercent: order.gst_percent,
        gstAmount: order.gst_amount,
        gstInclusive: order.gst_inclusive,
        deliveryFee: order.delivery_fee,
        total: order.order_total,
        date: new Date(order.created_at).toLocaleString("en-IN"),
        theatreService: order.theatre_service,
      };

      try {
        await printReceipt(buildEscPosReceipt(receiptData), buildHtmlReceipt(receiptData));
        toast.success(`New order ${orderId} — receipt printed`);
      } catch {
        toast.error(`New order ${orderId} — printing failed`);
      }
    });

    return () => {
      unsubscribe();
      disconnectOrderSocket();
    };
  }, []);
}
