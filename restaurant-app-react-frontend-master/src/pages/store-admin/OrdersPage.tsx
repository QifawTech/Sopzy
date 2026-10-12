import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { OrdersTable } from "@/components/store-admin/orders/OrdersTable";
import { Pagination } from "@/components/shared/Pagination";
import { useAdminOrders, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import { isRestaurantStore, isFoodStore } from "@/lib/storeType";
import { storeApi } from "@/lib/api";

export default function OrdersPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { data, isLoading, refetch } = useAdminOrders(storeId, page, pageSize, "pos");
  const [canDelete, setCanDelete] = useState(false);

  useEffect(() => {
    if (!storeId) return;
    storeApi.getById(storeId).then((s) => setCanDelete(!!s.allow_order_delete)).catch(() => {});
  }, [storeId]);

  const orders = data?.items ?? [];
  const total = data?.total ?? 0;

  if (isLoading && orders.length === 0) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "POS Orders" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">POS Orders</h1>
        <Link to="/store-admin/create-order" className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
          <Plus size={16} /> Create Order
        </Link>
      </div>
      <OrdersTable orders={orders} isRestaurant={isRestaurantStore()} showStatus={isFoodStore()} variant="pos" canDelete={canDelete} onDeleted={() => refetch()} />
      <Pagination page={page} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
    </div>
  );
}
