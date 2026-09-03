import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { CategoriesTable } from "@/components/store-admin/categories/CategoriesTable";
import { AddCategoryDialog } from "@/components/store-admin/categories/AddCategoryDialog";
import { EditCategoryDialog } from "@/components/store-admin/categories/EditCategoryDialog";
import { Pagination } from "@/components/shared/Pagination";
import { useCategories, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import type { MenuCategory } from "@/types";

export default function CategoriesPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [showAdd, setShowAdd] = useState(false);
  const [editCategory, setEditCategory] = useState<MenuCategory | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading } = useCategories(storeId, page, pageSize);

  const categories = data?.items ?? [];
  const total = data?.total ?? 0;

  const handleMutationSuccess = (): void => {
    queryClient.invalidateQueries({ queryKey: ["categories"] });
  };

  if (isLoading && categories.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Catalog" }, { label: "Categories" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Categories</h1>
        <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
          <Plus size={16} /> Add Category
        </button>
      </div>
      <CategoriesTable categories={categories} onEdit={setEditCategory} onRefresh={handleMutationSuccess} />
      <Pagination page={page} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      <AddCategoryDialog isOpen={showAdd} onClose={() => setShowAdd(false)} storeId={storeId} onSuccess={handleMutationSuccess} />
      <EditCategoryDialog isOpen={!!editCategory} category={editCategory} onClose={() => setEditCategory(null)} onSuccess={handleMutationSuccess} />
    </div>
  );
}
