import { useEffect, useState } from "react";
import { Plus, Loader2, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { BannerDialog } from "@/components/banners/BannerDialog";
import { bannerApi, menuApi } from "@/lib/api";
import { useBanners } from "@/lib/bannerQueries";
import { isFoodStore } from "@/lib/storeType";
import type { MenuItem } from "@/types";

export default function StoreBannersPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const [showAdd, setShowAdd] = useState(false);
  const [items, setItems] = useState<MenuItem[]>([]);
  const queryClient = useQueryClient();
  const { data, isLoading } = useBanners({});

  useEffect(() => {
    if (storeId) {
      menuApi.getAdminMenu(storeId, 1, 100).then((r) => setItems(r.items)).catch(() => setItems([]));
    }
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

  const handleToggle = async (id: string, active: boolean): Promise<void> => {
    try {
      await bannerApi.update(id, { active: !active });
      refresh();
    } catch {
      toast.error("Failed to update banner");
    }
  };

  const banners = data?.items ?? [];

  if (!isFoodStore()) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Banners" }]} />
        <p className="text-sm text-subtle text-center py-10">Banners are for restaurant and cafe stores only.</p>
      </div>
    );
  }

  if (isLoading && banners.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Banners" }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Banners</h1>
          <p className="text-sm text-subtle mt-1">Store shows inside your restaurant page. Global shows on home for all users.</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
          <Plus size={16} /> Add Banner
        </button>
      </div>
      {banners.length === 0 ? (
        <p className="text-sm text-subtle text-center py-10">No banners yet. Add your first offer or combo banner.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {banners.map((b) => (
            <div key={b._id} className="bg-white rounded-xl border border-card-border overflow-hidden">
              {b.image && <img src={b.image} alt={b.title} className="w-full h-36 object-cover" />}
              <div className="p-4">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-heading flex-1 truncate">{b.title}</p>
                  <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full capitalize ${b.scope === "global" ? "bg-purple-50 text-purple-700" : "bg-coral/10 text-coral"}`}>
                    {b.scope}
                  </span>
                </div>
                {b.subtitle && <p className="text-xs text-subtle mt-1 truncate">{b.subtitle}</p>}
                <div className="flex items-center gap-2 mt-3">
                  <button
                    onClick={() => handleToggle(b._id, b.active)}
                    className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${b.active ? "bg-green-500" : "bg-gray-300"}`}
                  >
                    <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform translate-y-0.5 ${b.active ? "translate-x-4.5" : "translate-x-0.5"}`} />
                  </button>
                  <span className="text-xs text-subtle">{b.active ? "Active" : "Off"}</span>
                  <button onClick={() => handleDelete(b._id)} className="ml-auto p-1.5 text-danger hover:bg-red-50 rounded-lg">
                    <Trash2 size={15} />
                  </button>
                </div>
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
        items={items}
      />
    </div>
  );
}
