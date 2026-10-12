import { useState, useEffect, useCallback, useRef } from "react";
import { orderApi } from "@/lib/api";
import { connectOrderSocket, onOrderEvent } from "@/lib/orderSocket";
import type { Order } from "@/types";

// Two payloads are the same order if either id matches — different endpoints
// (getToday / status PATCH / socket) don't always serialize both ids identically.
const sameOrder = (a: Order, b: Order): boolean =>
  (!!a._id && a._id === b._id) || (!!a.order_id && a.order_id === b.order_id);

interface UseOrderQueueOptions {
  onNewOrder?: (order: Order) => void;
  onUpdatedOrder?: (order: Order, prev: Order | null) => void;
}

interface OrderQueue {
  orders: Order[];
  applyOrder: (order: Order) => void;
  isLoading: boolean;
}

// Live order feed for the KOT board and captain status view. Seeds from today's
// orders, then merges `new_order` / `order_updated` / `payment_updated` socket
// events. The socket is a shared singleton (also used by the receipt printer), so
// this only adds a listener — it never disconnects the socket.
export function useOrderQueue(options?: UseOrderQueueOptions): OrderQueue {
  const storeId = localStorage.getItem("store_id") || "";
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const onNewOrderRef = useRef(options?.onNewOrder);
  const onUpdatedOrderRef = useRef(options?.onUpdatedOrder);
  const ordersRef = useRef<Order[]>([]);
  ordersRef.current = orders;

  useEffect(() => {
    onNewOrderRef.current = options?.onNewOrder;
    onUpdatedOrderRef.current = options?.onUpdatedOrder;
  });

  const applyOrder = useCallback((order: Order): void => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => sameOrder(o, order));
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = order;
        return next;
      }
      return [order, ...prev];
    });
  }, []);

  useEffect(() => {
    if (!storeId) return;
    let active = true;

    orderApi
      .getToday(storeId)
      .then((list) => {
        if (active) setOrders(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        // Surface the seed failure — an empty board is often a 403 on this REST
        // endpoint for staff roles, not an actual absence of orders.
        console.error("[useOrderQueue] failed to load today's orders", err);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    connectOrderSocket();
    const unsubscribe = onOrderEvent((event) => {
      if (event.event === "new_order") {
        onNewOrderRef.current?.(event.data);
      } else if (onUpdatedOrderRef.current) {
        const prev = ordersRef.current.find((o) => sameOrder(o, event.data)) ?? null;
        onUpdatedOrderRef.current(event.data, prev);
      }
      applyOrder(event.data);
    });

    // Safety net: same 5s refetch as Captain POS, so the board self-syncs
    // even when the socket drops. Silent merge only — beeps stay socket-only.
    const interval = setInterval(() => {
      orderApi
        .getToday(storeId)
        .then((list) => {
          if (active && Array.isArray(list)) list.forEach(applyOrder);
        })
        .catch(() => { /* next tick retries */ });
    }, 5000);

    return () => {
      active = false;
      unsubscribe();
      clearInterval(interval);
    };
  }, [storeId, applyOrder]);

  return { orders, applyOrder, isLoading };
}
