import { useState, useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { SidebarContext } from "./SidebarContext";
import { useOrderPrinter } from "@/hooks/useOrderPrinter";
import { storeApi } from "@/lib/api";
import { featureKeyForPath, readStoredFeatureFlags, storeFeatureFlags } from "@/lib/storeFeatures";
import type { StoreFeatureKey } from "@/lib/storeFeatures";
import { cn } from "@/lib/utils";

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  useEffect(() => {
    const handler = (): void => setIsMobile(window.innerWidth < 1024);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);
  return isMobile;
}

export function AdminLayout() {
  const isMobile = useIsMobile();
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1024);
  useOrderPrinter();

  const location = useLocation();
  const isStoreAdmin = localStorage.getItem("is_store_admin") === "true";
  const isSuperAdmin = localStorage.getItem("is_super_admin") === "true";
  const storeId = localStorage.getItem("store_id") || "";
  const [featureFlags, setFeatureFlags] = useState<Record<StoreFeatureKey, boolean>>(() => readStoredFeatureFlags());

  useEffect(() => {
    if (!isStoreAdmin || isSuperAdmin || !storeId) return;
    storeApi.getById(storeId)
      .then((s) => setFeatureFlags(storeFeatureFlags(s)))
      .catch(() => {});
  }, [isStoreAdmin, isSuperAdmin, storeId]);

  const featureKey = isStoreAdmin && !isSuperAdmin ? featureKeyForPath(location.pathname) : null;
  if (featureKey && !featureFlags[featureKey]) {
    return <Navigate to="/store-admin/dashboard" replace />;
  }

  return (
    <SidebarContext.Provider value={{ collapsed, toggle: () => setCollapsed((p) => !p) }}>
      <div className="flex h-dvh overflow-hidden">
        {isMobile && !collapsed && (
          <div
            className="fixed inset-0 bg-black/50 z-40"
            onClick={() => setCollapsed(true)}
          />
        )}
        <div
          className={cn(
            isMobile && "fixed z-50 h-dvh transition-transform duration-300",
            isMobile && collapsed && "-translate-x-full",
            isMobile && !collapsed && "translate-x-0"
          )}
        >
          <Sidebar
            collapsed={isMobile ? false : collapsed}
            onClose={() => setCollapsed(true)}
          />
        </div>
        <main className="flex-1 overflow-y-auto" style={{ backgroundColor: "#f0f2f5" }}>
          <div className="p-4 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
    </SidebarContext.Provider>
  );
}
