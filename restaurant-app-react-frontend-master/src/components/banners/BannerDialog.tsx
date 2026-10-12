import { useState } from "react";
import { X, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { handleImageUpload } from "@/lib/upload";
import { bannerApi } from "@/lib/api";
import type { BannerScope, MenuItem } from "@/types";

interface BannerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  // Store admin: fixed to own store. Super admin passes stores + picks one.
  fixedScope?: BannerScope;
  allowScopeSelect?: boolean;
  defaultStoreId?: string;
  stores?: { id: string; name: string }[];
  items: MenuItem[];
  onStoreChange?: (storeId: string) => void;
}

// One banner form for both admins. Image + linked item/combo picked by hand.
// Payment for store-owned global banners comes later — allowed free now.
export function BannerDialog({
  isOpen, onClose, onSuccess, fixedScope, allowScopeSelect,
  defaultStoreId, stores, items, onStoreChange,
}: BannerDialogProps) {
  const [scope, setScope] = useState<BannerScope>(fixedScope ?? "store");
  const [storeId, setStoreId] = useState(defaultStoreId ?? "");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [menuItem, setMenuItem] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  if (!isOpen) return null;

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleImageUpload(file, setUploading);
    if (url) setImageUrl(url);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (allowScopeSelect && scope === "global" && !storeId && (stores ?? []).length > 0) {
      // Global without a store = generic Sopzy offer. Allowed.
    }
    setIsLoading(true);
    try {
      await bannerApi.create({
        scope: allowScopeSelect ? scope : (fixedScope ?? "store"),
        ...(storeId ? { store: storeId } : {}),
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        image: imageUrl || undefined,
        menu_item: menuItem || undefined,
        active: true,
      });
      toast.success("Banner added successfully");
      onSuccess();
      onClose();
      setTitle(""); setSubtitle(""); setImageUrl(""); setMenuItem("");
    } catch (err) {
      const message = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to add banner";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Add Banner</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {allowScopeSelect && (
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Scope *</label>
              <div className="grid grid-cols-2 gap-2">
                {(["store", "global"] as BannerScope[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`px-3 py-2 text-sm font-medium rounded-lg border transition-colors capitalize ${scope === s ? "bg-heading text-white border-heading" : "border-card-border text-heading hover:bg-muted-bg"}`}
                  >
                    {s === "store" ? "Store" : "Global"}
                  </button>
                ))}
              </div>
              {scope === "global" && <p className="text-xs text-subtle mt-1.5">Global shows on home for all users. Free for now, paid later.</p>}
              {scope === "store" && <p className="text-xs text-subtle mt-1.5">Store shows inside your restaurant page only.</p>}
            </div>
          )}
          {stores && stores.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Restaurant</label>
              <select
                value={storeId}
                onChange={(e) => { setStoreId(e.target.value); setMenuItem(""); onStoreChange?.(e.target.value); }}
                className="w-full px-3 py-2.5 text-sm"
              >
                <option value="">Sopzy offer (no restaurant)</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Title *</label>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Family Combo @ Rs.499" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Subtitle</label>
            <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="This weekend only" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Banner image</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" />
              <span className="text-sm text-subtle">{uploading ? "Uploading..." : imageUrl ? "Change image" : "Upload image"}</span>
              <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
            {imageUrl && <img src={imageUrl} alt="Preview" className="mt-2 w-full h-28 rounded-lg object-cover" />}
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Linked item (tap opens it)</label>
            <select value={menuItem} onChange={(e) => setMenuItem(e.target.value)} className="w-full px-3 py-2.5 text-sm">
              <option value="">No link (info only)</option>
              {items.map((i) => (
                <option key={i._id} value={i._id}>{i.name}{i.is_combo ? " (Combo)" : ""}{i.status ? "" : " (off)"}</option>
              ))}
            </select>
            {items.length === 0 && (
              <p className="text-xs text-subtle mt-1.5">No dishes found. Add dishes in Menu Items first.</p>
            )}
          </div>
          <button type="submit" disabled={isLoading || uploading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Adding..." : "Add Banner"}
          </button>
        </form>
      </div>
    </div>
  );
}
