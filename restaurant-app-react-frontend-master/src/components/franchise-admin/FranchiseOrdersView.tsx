import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Pagination } from "@/components/shared/Pagination";
import { franchiseAdminApi } from "@/lib/api";
import { FranchiseOrdersTable } from "./FranchiseOrdersTable";
import { useFranchiseStore } from "@/pages/franchise-admin/franchiseStoreContext";
import { franchiseErrorMessage } from "@/pages/franchise-admin/helpers";

interface FranchiseOrdersViewProps {
  mode: "pos" | "app";
}

export function FranchiseOrdersView({ mode }: FranchiseOrdersViewProps) {
  const store = useFranchiseStore();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const isApp = mode === "app";
  const featureDisabled = isApp && store.sopzy_orders_enabled === false;

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["franchise-admin", "orders", mode, store._id, page, pageSize],
    queryFn: () => franchiseAdminApi.getOrders(store._id, { page, limit: pageSize, order_type: mode }),
    enabled: !featureDisabled,
  });

  const orders = data?.items ?? [];
  const total = data?.total ?? 0;
  const detailBasePath = `/franchise-admin/stores/${store._id}/${isApp ? "sopzy-orders" : "orders"}`;

  if (featureDisabled) {
    return (
      <div className="rounded-xl border border-card-border bg-white p-8 text-center text-sm text-subtle">
        Sopzy Orders is not enabled for this store.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">{isApp ? "Sopzy Orders" : "Orders"}</h1>
          <p className="text-sm text-subtle mt-1">
            {isApp ? "Customer app orders placed with this store." : "In-store POS orders for this store."}
          </p>
        </div>
        {isFetching && <Loader2 size={16} className="animate-spin text-subtle" />}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load orders.")}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : (
        <>
          <FranchiseOrdersTable orders={orders} detailBasePath={detailBasePath} mode={mode} />
          <Pagination
            page={page}
            total={total}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </>
      )}
    </div>
  );
}
