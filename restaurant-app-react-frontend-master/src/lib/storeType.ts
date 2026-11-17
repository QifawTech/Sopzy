// Food-only features (coupons, banners, Sopzy orders) show for
// restaurant + cafe stores. Tea shops + theatres hide them in admin.
// Unknown type = show (old behavior, safe default).
export const FOOD_STORE_TYPES = ["restaurant", "cafe"];

export function getStoreType(): string {
  try {
    const raw = localStorage.getItem("store");
    if (!raw) return "";
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      const t = (parsed as { type?: unknown }).type;
      return typeof t === "string" ? t.toLowerCase() : "";
    }
    return "";
  } catch {
    return "";
  }
}

export function isFoodStore(): boolean {
  const t = getStoreType();
  if (!t) return true;
  return FOOD_STORE_TYPES.includes(t);
}

// Stores that receive delivery orders from the customer app.
export const APP_ORDER_STORE_TYPES = ["restaurant", "cafe", "tea_shop"];

export function isAppOrderStore(): boolean {
  const t = getStoreType();
  if (!t) return true;
  return APP_ORDER_STORE_TYPES.includes(t);
}

export function isQuickServeStore(): boolean {
  const t = getStoreType();
  return t === "cafe" || t === "tea_shop";
}

export function isRestaurantStore(): boolean {
  return getStoreType() === "restaurant";
}
