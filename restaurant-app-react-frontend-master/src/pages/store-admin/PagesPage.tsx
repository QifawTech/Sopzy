import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { Pagination } from "@/components/shared/Pagination";
import { PagesTable } from "@/components/store-admin/pages/PagesTable";
import { useStorePagesAdmin, DEFAULT_PAGE_SIZE } from "@/lib/queries";

export default function PagesPage() {
  const navigate = useNavigate();
  const storeId = localStorage.getItem("store_id") || "";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const queryClient = useQueryClient();
  const { data, isLoading } = useStorePagesAdmin(storeId, page, pageSize);

  const pages = data?.items ?? [];
  const total = data?.total ?? 0;

  const handleRefresh = (): void => {
    queryClient.invalidateQueries({ queryKey: ["storePages"] });
  };

  if (isLoading && pages.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Pages" }]}
      />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Pages</h1>
          <p className="text-sm text-subtle mt-1">
            Custom pages shown in your shop's footer (e.g. About Us, Refund Policy).
          </p>
        </div>
        <button
          onClick={() => navigate("/store-admin/pages/new")}
          className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors"
        >
          <Plus size={16} /> New Page
        </button>
      </div>
      <PagesTable pages={pages} onRefresh={handleRefresh} />
      <Pagination
        page={page}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
