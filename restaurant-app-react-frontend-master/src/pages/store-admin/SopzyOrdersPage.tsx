import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { OrdersTable } from "@/components/store-admin/orders/OrdersTable";
import { Pagination } from "@/components/shared/Pagination";
import { useAdminOrders, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import { isAppOrderStore, isQuickServeStore, isRestaurantStore } from "@/lib/storeType";
import { storeApi } from "@/lib/api";

export default function SopzyOrdersPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { data, isLoading, refetch } = useAdminOrders(storeId, page, pageSize, "app");
  const [canDelete, setCanDelete] = useState(false);

  useEffect(() => {
    if (!storeId) return;
    storeApi.getById(storeId).then((s) => setCanDelete(!!s.allow_order_delete)).catch(() => {});
  }, [storeId]);

  const orders = data?.items ?? [];
  const total = data?.total ?? 0;

  if (!isAppOrderStore()) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Sopzy Orders" }]} />
        <p className="text-sm text-subtle text-center py-10">Sopzy orders are for restaurant, cafe and tea shops only.</p>
      </div>
    );
  }

  if (isLoading && orders.length === 0) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Sopzy Orders" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Sopzy Orders</h1>
      </div>
      <OrdersTable orders={orders} isRestaurant={isRestaurantStore()} showStatus variant="app" canDelete={canDelete} onDeleted={() => refetch()} quickServe={isQuickServeStore()} onChanged={() => refetch()} />
      <Pagination page={page} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
    </div>
  );
}
