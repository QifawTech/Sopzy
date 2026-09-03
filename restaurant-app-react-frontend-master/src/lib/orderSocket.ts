import type { Order } from "@/types";

export type OrderEventType = "new_order" | "order_updated" | "payment_updated";

export interface OrderEvent {
  event: OrderEventType;
  data: Order;
}

type OrderEventListener = (event: OrderEvent) => void;

const WS_BASE = import.meta.env.VITE_WS_BASE_URL || "ws://localhost:8000";
const RECONNECT_DELAY = 3000;
const MAX_RECONNECT_DELAY = 30000;

let socket: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let currentDelay = RECONNECT_DELAY;
let intentionalClose = false;
const listeners = new Set<OrderEventListener>();

function getWsUrl(): string | null {
  const storeId = localStorage.getItem("store_id");
  const token = localStorage.getItem("access_token");
  if (!storeId || !token) return null;
  return `${WS_BASE}/ws/store/${storeId}/orders?token=${encodeURIComponent(token)}`;
}

function handleMessage(event: MessageEvent): void {
  try {
    const parsed: OrderEvent = JSON.parse(event.data);
    console.log("[OrderSocket] Received:", parsed);
    if (parsed.event && parsed.data) {
      listeners.forEach((listener) => listener(parsed));
    }
  } catch {
    // ignore malformed messages
  }
}

function scheduleReconnect(): void {
  if (intentionalClose) return;
  if (reconnectTimer) clearTimeout(reconnectTimer);

  reconnectTimer = setTimeout(() => {
    connectOrderSocket();
    currentDelay = Math.min(currentDelay * 1.5, MAX_RECONNECT_DELAY);
  }, currentDelay);
}

export function connectOrderSocket(): void {
  if (socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING) {
    return;
  }

  const url = getWsUrl();
  if (!url) return;

  intentionalClose = false;

  try {
    socket = new WebSocket(url);

    socket.onopen = () => {
      currentDelay = RECONNECT_DELAY;
    };

    socket.onmessage = handleMessage;

    socket.onclose = () => {
      socket = null;
      scheduleReconnect();
    };

    socket.onerror = () => {
      socket?.close();
    };
  } catch {
    scheduleReconnect();
  }
}

export function disconnectOrderSocket(): void {
  intentionalClose = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (socket) {
    socket.close();
    socket = null;
  }
}

export function onOrderEvent(listener: OrderEventListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isSocketConnected(): boolean {
  return socket?.readyState === WebSocket.OPEN;
}
