import { useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Pagination } from "@/components/shared/Pagination";
import { franchiseAdminApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { useFranchiseStore } from "./franchiseStoreContext";
import { franchiseErrorMessage } from "./helpers";

type StatusFilter = "all" | "active" | "inactive";

export default function CatalogPage() {
  const store = useFranchiseStore();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [status, setStatus] = useState<StatusFilter>("all");

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["franchise-admin", "catalog", store._id, page, pageSize, status],
    queryFn: () =>
      franchiseAdminApi.getCatalog(store._id, {
        page,
        limit: pageSize,
        status: status === "all" ? undefined : status === "active",
      }),
  });

  const categories = data?.categories ?? [];
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const categoryMap = new Map(categories.map((c) => [c._id, c.category_name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Catalog</h1>
          <p className="text-sm text-subtle mt-1">
            Menu items for {store.name} across {categories.length} categor{categories.length === 1 ? "y" : "ies"}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isFetching && <Loader2 size={16} className="animate-spin text-subtle" />}
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as StatusFilter);
              setPage(1);
            }}
            className="px-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading"
          >
            <option value="all">All items</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load catalog.")}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-card-border">
                    <th className="text-left text-xs font-medium text-subtle px-5 py-3">Item</th>
                    <th className="text-left text-xs font-medium text-subtle px-5 py-3">Category</th>
                    <th className="text-right text-xs font-medium text-subtle px-5 py-3">Price</th>
                    <th className="text-left text-xs font-medium text-subtle px-5 py-3">Online offer</th>
                    <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.image ? (
                            <img src={item.image} alt={item.name} className="w-10 h-10 rounded-lg object-cover border border-card-border shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                              <ImageOff size={16} className="text-subtle" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {item.is_veg !== undefined && (
                                <span className={`w-2 h-2 rounded-full shrink-0 ${item.is_veg ? "bg-green-600" : "bg-red-600"}`} title={item.is_veg ? "Veg" : "Non-veg"} />
                              )}
                              <p className="text-sm font-medium text-heading truncate">{item.name}</p>
                              {item.is_combo && <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-purple-50 text-purple-700">Combo</span>}
                            </div>
                            {item.description && <p className="text-xs text-subtle line-clamp-1 mt-0.5">{item.description}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-subtle">{categoryMap.get(item.category) || item.categoryName || "-"}</td>
                      <td className="px-5 py-3.5 text-right text-sm font-medium text-heading whitespace-nowrap">{formatCurrency(item.price)}</td>
                      <td className="px-5 py-3.5 text-sm text-subtle">
                        {(item.discount_percent ?? 0) > 0 ? `${item.discount_percent}% off` : item.free_delivery ? "Free delivery" : "-"}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${item.status ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                          {item.status ? "Active" : "Inactive"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-subtle text-sm">No menu items found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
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
