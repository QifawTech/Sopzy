import { useEffect, useState } from "react";
import { Plus, Loader2, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { BannerDialog } from "@/components/banners/BannerDialog";
import { bannerApi, menuApi, storeApi } from "@/lib/api";
import { useBanners } from "@/lib/bannerQueries";
import type { MenuItem } from "@/types";

export default function SuperBannersPage() {
  const [showAdd, setShowAdd] = useState(false);
  const [stores, setStores] = useState<{ id: string; name: string }[]>([]);
  const [storeId, setStoreId] = useState("");
  const [items, setItems] = useState<MenuItem[]>([]);
  const queryClient = useQueryClient();
  const { data, isLoading } = useBanners({ scope: "global" });

  useEffect(() => {
    storeApi.getAll(1, 100).then((r) => {
      setStores(r.items.map((s) => ({ id: s._id || s.id || "", name: s.name })));
    }).catch(() => setStores([]));
  }, []);

  useEffect(() => {
    if (!storeId) {
      setItems([]);
      return;
    }
    menuApi.getAdminMenu(storeId, 1, 100).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [storeId]);

  const refresh = (): void => {
    queryClient.invalidateQueries({ queryKey: ["banners"] });
  };

  const handleDelete = async (id: string): Promise<void> => {
    if (!confirm("Delete this banner?")) return;
    try {
      await bannerApi.remove(id);
      toast.success("Banner deleted");
      refresh();
    } catch {
      toast.error("Failed to delete banner");
    }
  };

  const banners = data?.items ?? [];

  if (isLoading && banners.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Banners" }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Global Banners</h1>
          <p className="text-sm text-subtle mt-1">Shown on customer home carousel for all users, with restaurant logo.</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
          <Plus size={16} /> Add Banner
        </button>
      </div>
      {banners.length === 0 ? (
        <p className="text-sm text-subtle text-center py-10">No global banners yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {banners.map((b) => (
            <div key={b._id} className="bg-white rounded-xl border border-card-border overflow-hidden">
              {b.image && <img src={b.image} alt={b.title} className="w-full h-36 object-cover" />}
              <div className="p-4 flex items-center gap-2">
                <p className="text-sm font-semibold text-heading flex-1 truncate">{b.title}</p>
                <button onClick={() => handleDelete(b._id)} className="p-1.5 text-danger hover:bg-red-50 rounded-lg">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <BannerDialog
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        onSuccess={refresh}
        allowScopeSelect
        defaultStoreId=""
        stores={stores}
        items={items}
        onStoreChange={setStoreId}
      />
    </div>
  );
}
