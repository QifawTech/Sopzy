import type { Store } from "@/types";

export type StoreFeatureKey =
  | "gst_reports_enabled"
  | "settlements_enabled"
  | "sopzy_orders_enabled"
  | "pages_enabled";

export const STORE_FEATURES: { key: StoreFeatureKey; label: string; description: string }[] = [
  { key: "gst_reports_enabled", label: "GST Reports", description: "Show GST Reports in the store sidebar" },
  { key: "settlements_enabled", label: "Settlements", description: "Show Settlements in the store sidebar" },
  { key: "sopzy_orders_enabled", label: "Sopzy Orders", description: "Show Sopzy Orders in the store sidebar" },
  { key: "pages_enabled", label: "Pages", description: "Show Pages in the store sidebar" },
];

export const STORE_FEATURE_DEFAULTS: Record<StoreFeatureKey, boolean> = {
  gst_reports_enabled: true,
  settlements_enabled: true,
  sopzy_orders_enabled: true,
  pages_enabled: true,
};

export function storeFeatureFlags(store: Partial<Store> | null | undefined): Record<StoreFeatureKey, boolean> {
  return {
    gst_reports_enabled: store?.gst_reports_enabled !== false,
    settlements_enabled: store?.settlements_enabled !== false,
    sopzy_orders_enabled: store?.sopzy_orders_enabled !== false,
    pages_enabled: store?.pages_enabled !== false,
  };
}

export function readStoredStore(): Partial<Store> | null {
  try {
    const raw = localStorage.getItem("store");
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function readStoredFeatureFlags(): Record<StoreFeatureKey, boolean> {
  return storeFeatureFlags(readStoredStore());
}

export function storeAdminHomePath(store: Partial<Store> | null | undefined): string {
  if (!store || store.food_court_id) return "/store-admin/dashboard";
  if (store.type === "food_court") return "/store-admin/hall/desk";
  if (store.type === "restaurant" || store.type === "cafe" || store.type === "tea_shop") {
    return store.pos_enabled === false ? "/store-admin/create-order" : "/restaurant/pos";
  }
  return "/store-admin/create-order";
}

export function featureKeyForPath(pathname: string): StoreFeatureKey | null {
  if (pathname === "/store-admin/gst-reports" || pathname.startsWith("/store-admin/gst-reports/")) {
    return "gst_reports_enabled";
  }
  if (pathname === "/store-admin/settlements" || pathname.startsWith("/store-admin/settlements/")) {
    return "settlements_enabled";
  }
  if (
    pathname === "/store-admin/sopzy-orders" ||
    pathname.startsWith("/store-admin/sopzy-orders/") ||
    pathname === "/store-admin/hall/app-orders" ||
    pathname.startsWith("/store-admin/hall/app-orders/") ||
    pathname === "/store-admin/counter-app-orders" ||
    pathname.startsWith("/store-admin/counter-app-orders/")
  ) {
    return "sopzy_orders_enabled";
  }
  if (pathname === "/store-admin/pages" || pathname.startsWith("/store-admin/pages/")) {
    return "pages_enabled";
  }
  return null;
}
