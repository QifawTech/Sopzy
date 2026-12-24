import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Loader2, Search } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { StoresTable } from "@/components/super-admin/stores/StoresTable";
import { EditStoreDialog } from "@/components/super-admin/stores/EditStoreDialog";
import { Pagination } from "@/components/shared/Pagination";
import { useStores, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import type { Store } from "@/types";

export default function StoresPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [editStore, setEditStore] = useState<Store | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching } = useStores(page, pageSize, search.trim());

  const stores = data?.items ?? [];
  const total = data?.total ?? 0;

  const handleMutationSuccess = (): void => {
    queryClient.invalidateQueries({ queryKey: ["stores"] });
  };

  if (isLoading && stores.length === 0) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Stores" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Stores</h1>
        <Link to="/admin/store/create" className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
          <Plus size={16} /> Create Store
        </Link>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search store, ID, phone or franchise"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading"
          />
        </div>
        {search && (
          <button
            onClick={() => {
              setSearch("");
              setPage(1);
            }}
            className="text-xs text-coral hover:underline"
          >
            Clear
          </button>
        )}
        {isFetching && <Loader2 size={16} className="animate-spin text-subtle" />}
      </div>
      <StoresTable stores={stores} onEdit={setEditStore} onDeleted={handleMutationSuccess} />
      <Pagination page={page} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      <EditStoreDialog isOpen={!!editStore} store={editStore} onClose={() => setEditStore(null)} onSuccess={handleMutationSuccess} />
    </div>
  );
}
