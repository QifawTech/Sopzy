import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { OrdersTable } from "@/components/store-admin/orders/OrdersTable";
import { Pagination } from "@/components/shared/Pagination";
import { useAdminOrders, DEFAULT_PAGE_SIZE } from "@/lib/queries";

export default function HallAppOrdersPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const storeName = localStorage.getItem("store_name") || "Food Court";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { data, isLoading, refetch } = useAdminOrders(storeId, page, pageSize, "app");

  const orders = data?.items ?? [];
  const total = data?.total ?? 0;

  if (isLoading && orders.length === 0) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: storeName }, { label: "Sopzy Orders" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Sopzy Orders</h1>
      </div>
      <OrdersTable orders={orders} showStatus variant="app" onChanged={() => refetch()} />
      <Pagination page={page} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
    </div>
  );
}
