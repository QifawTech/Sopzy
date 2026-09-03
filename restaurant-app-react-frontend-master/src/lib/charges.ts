import type { CartCharges } from "@/types";

// Subset of Store carrying the charge configuration.
export interface ChargeConfig {
  gst_enabled?: boolean;
  gst_percent?: number;
  gst_inclusive?: boolean;
  delivery_fee_enabled?: boolean;
  delivery_fee?: number;
}

// Computes the cart breakdown from a store's charge config. GST applies to the
// items subtotal (exclusive = added on top; inclusive = already in the price, split
// out but not added). The delivery fee is applied only when `applyDelivery` is true
// (delivery method / deliver-to-seat) and enabled. Mirrors the backend's
// authoritative compute so the customer/staff sees the same total that is charged.
export function computeCharges(config: ChargeConfig, subtotal: number, applyDelivery: boolean): CartCharges {
  const gstPercent = config.gst_percent ?? 0;
  const gstEnabled = !!config.gst_enabled && gstPercent > 0;
  const gstInclusive = !!config.gst_inclusive;
  const rawGst = gstInclusive ? subtotal - subtotal / (1 + gstPercent / 100) : (subtotal * gstPercent) / 100;
  const gstAmount = gstEnabled ? Math.round(rawGst * 100) / 100 : 0;
  const deliveryFee = applyDelivery && config.delivery_fee_enabled ? config.delivery_fee ?? 0 : 0;
  const total = subtotal + deliveryFee + (gstInclusive ? 0 : gstAmount);
  return { subtotal, gstEnabled, gstInclusive, gstPercent, gstAmount, deliveryFee, total };
}

// Reads the persisted store's charge config from localStorage (set at login / by the
// shop). Used by the POS screens which don't fetch the store via React Query.
export function getStoredChargeConfig(): ChargeConfig {
  try {
    const raw = localStorage.getItem("store");
    return raw ? (JSON.parse(raw) as ChargeConfig) : {};
  } catch {
    return {};
  }
}
