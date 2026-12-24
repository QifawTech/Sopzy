import { useState, useEffect } from "react";
import { Plus, Upload, Download, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { MenuItemsTable } from "@/components/store-admin/menu/MenuItemsTable";
import { AddItemDialog } from "@/components/store-admin/menu/AddItemDialog";
import { AddComboDialog } from "@/components/store-admin/menu/AddComboDialog";
import { EditItemDialog } from "@/components/store-admin/menu/EditItemDialog";
import { Pagination } from "@/components/shared/Pagination";
import { useAdminMenu, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import { menuApi, storeApi } from "@/lib/api";
import type { MenuItem, MenuCategory } from "@/types";

export default function MenuPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showAddCombo, setShowAddCombo] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [comboItems, setComboItems] = useState<MenuItem[]>([]);
  const [editItem, setEditItem] = useState<MenuItem | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const queryClient = useQueryClient();
  const { data, isLoading } = useAdminMenu(storeId, page, pageSize);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const [storeType, setStoreType] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem("store");
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" ? parsed.type ?? null : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (storeType === "restaurant" || !storeId) return;
    storeApi.getById(storeId).then((s) => {
      if (s?.type) {
        setStoreType(s.type);
        try { localStorage.setItem("store", JSON.stringify(s)); } catch { /* ignore */ }
      }
    }).catch(() => { /* menu still works, restaurant extras stay hidden */ });
  }, [storeId, storeType]);
  const isRestaurant = storeType === "restaurant";

  useEffect(() => {
    if (storeId) {
      menuApi.getCategories(storeId, 1, 100).then((r) => setCategories(r.items)).catch(() => setCategories([]));
      menuApi.getAdminMenu(storeId, 1, 100).then((r) => setComboItems(r.items)).catch(() => setComboItems([]));
    }
  }, [storeId]);

  const handleMutationSuccess = (): void => {
    queryClient.invalidateQueries({ queryKey: ["menu"] });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const imported = await storeApi.importMenuFile(storeId, file);
      const { items_imported, categories_imported, errors } = imported.results;
      if (errors?.length) {
        toast.warning(`${items_imported} items, ${categories_imported} categories imported. ${errors.length} row(s) failed.`);
      } else {
        toast.success(`${items_imported} items, ${categories_imported} categories imported`);
      }
      handleMutationSuccess();
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to import file";
      toast.error(message);
    } finally {
      setIsImporting(false);
      e.target.value = "";
    }
  };

  if (isLoading && items.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Catalog" }, { label: "Menu Items" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Menu Items</h1>
        <div className="flex items-center gap-2">
          <a href="/sample_menu.xlsx" download className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors">
            <Download size={16} /> Sample XLSX
          </a>
          <label className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors ${isImporting ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}>
            {isImporting ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            Import XLSX
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" disabled={isImporting} />
          </label>
          <button onClick={() => setBulkMode((v) => !v)} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border transition-colors ${bulkMode ? "bg-heading text-white border-heading" : "border-card-border text-heading hover:bg-muted-bg"}`}>
            <Plus size={16} /> Discount All
          </button>
          <button onClick={() => setShowAddCombo(true)} className="flex items-center gap-2 px-4 py-2.5 bg-heading text-white text-sm font-medium rounded-lg hover:opacity-90 transition-colors">
            <Plus size={16} /> Add Combo
          </button>
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
            <Plus size={16} /> Add Item
          </button>
        </div>
      </div>
      <MenuItemsTable items={items} categories={categories} onEdit={setEditItem} onRefresh={handleMutationSuccess} bulkMode={bulkMode} onBulkModeChange={setBulkMode} />
      <Pagination page={page} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      <AddItemDialog isOpen={showAdd} onClose={() => setShowAdd(false)} storeId={storeId} categories={categories} onSuccess={handleMutationSuccess} isRestaurant={isRestaurant} />
      <AddComboDialog isOpen={showAddCombo} onClose={() => setShowAddCombo(false)} storeId={storeId} categories={categories} items={comboItems.length > 0 ? comboItems : items} onSuccess={handleMutationSuccess} />
      <EditItemDialog isOpen={!!editItem} item={editItem} onClose={() => setEditItem(null)} categories={categories} onSuccess={handleMutationSuccess} isRestaurant={isRestaurant} />
    </div>
  );
}
