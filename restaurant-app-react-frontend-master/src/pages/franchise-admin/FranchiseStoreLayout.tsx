import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { ClipboardList, FileSpreadsheet, FileText, LayoutDashboard, Loader2, Users, UtensilsCrossed, Wallet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { franchiseAdminApi } from "@/lib/api";
import { FranchiseStoreContext } from "./franchiseStoreContext";
import { franchiseErrorMessage } from "./helpers";

interface TabDef {
  label: string;
  to: string;
  end?: boolean;
  icon: React.ReactNode;
}

export default function FranchiseStoreLayout() {
  const { storeId } = useParams<{ storeId: string }>();
  const { data: store, isLoading, error } = useQuery({
    queryKey: ["franchise-admin", "store", storeId],
    queryFn: () => franchiseAdminApi.getStore(storeId!),
    enabled: !!storeId,
  });

  if (isLoading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  if (!store || !storeId) {
    return (
      <div className="space-y-4">
        <Breadcrumb items={[{ label: "Stores", path: "/franchise-admin/stores" }, { label: "Store" }]} />
        <div className="rounded-xl border border-card-border bg-white p-8 text-center">
          <p className="text-sm text-subtle">{franchiseErrorMessage(error, "Store not found or you do not have access to it.")}</p>
          <Link to="/franchise-admin/stores" className="mt-3 inline-block text-sm text-coral hover:underline">Back to stores</Link>
        </div>
      </div>
    );
  }

  const base = `/franchise-admin/stores/${storeId}`;
  const tabs: TabDef[] = [
    { label: "Dashboard", to: base, end: true, icon: <LayoutDashboard size={15} /> },
    { label: "Catalog", to: `${base}/catalog`, icon: <UtensilsCrossed size={15} /> },
    { label: "Orders", to: `${base}/orders`, icon: <ClipboardList size={15} /> },
  ];
  if (store.sopzy_orders_enabled !== false) {
    tabs.push({ label: "Sopzy Orders", to: `${base}/sopzy-orders`, icon: <ClipboardList size={15} /> });
  }
  if (store.gst_reports_enabled !== false) {
    tabs.push({ label: "GST Reports", to: `${base}/gst-reports`, icon: <FileSpreadsheet size={15} /> });
  }
  if (store.settlements_enabled !== false) {
    tabs.push({ label: "Settlements", to: `${base}/settlements`, icon: <Wallet size={15} /> });
  }
  if (store.pages_enabled !== false) {
    tabs.push({ label: "Pages", to: `${base}/pages`, icon: <FileText size={15} /> });
  }
  if (store.type === "restaurant" || store.type === "cafe") {
    tabs.push({ label: "Staff", to: `${base}/staff`, icon: <Users size={15} /> });
  }

  return (
    <FranchiseStoreContext.Provider value={store}>
      <div className="space-y-6">
        <Breadcrumb items={[{ label: "Stores", path: "/franchise-admin/stores" }, { label: store.name }]} />

        <div className="bg-white rounded-xl border border-card-border p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {store.logo && (
                <img src={store.logo} alt={store.name} className="w-14 h-14 rounded-xl object-cover border border-card-border shrink-0" />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold text-heading truncate">{store.name}</h1>
                  <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full ${store.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                    {store.status ? "Active" : "Inactive"}
                  </span>
                  <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-muted-bg text-subtle">Read-only</span>
                </div>
                <p className="text-sm text-subtle mt-1 capitalize">
                  {store.type.replace("_", " ")}
                  {store.phone ? ` · ${store.phone}` : ""}
                  {store.address ? ` · ${store.address}` : ""}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-1 border-t border-card-border pt-3">
            {tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive ? "bg-coral text-white" : "text-heading hover:bg-muted-bg"
                  }`
                }
              >
                {tab.icon}
                {tab.label}
              </NavLink>
            ))}
          </div>
        </div>

        <Outlet />
      </div>
    </FranchiseStoreContext.Provider>
  );
}
