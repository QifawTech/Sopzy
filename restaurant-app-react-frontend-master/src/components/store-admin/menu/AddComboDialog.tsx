import { useState } from "react";
import { X, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { handleImageUpload } from "@/lib/upload";
import { menuApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { MenuItem, MenuCategory } from "@/types";

interface AddComboDialogProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  categories: MenuCategory[];
  items: MenuItem[];
  onSuccess: () => void;
}

// Separate combo builder (Swiggy/Zomato style). Pick 2+ existing dishes,
// set 1 combo price + image. Saved as a normal menu item with is_combo,
// so POS, bills, kitchen and refunds work with zero order changes.
export function AddComboDialog({ isOpen, onClose, storeId, categories, items, onSuccess }: AddComboDialogProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  if (!isOpen) return null;

  const togglePick = (id: string): void => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const pickedTotal = items.filter((i) => picked.includes(i._id)).reduce((s, i) => s + i.price, 0);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleImageUpload(file, setUploading);
    if (url) setImageUrl(url);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim() || !price || !category) {
      toast.error("Name, price and category are required");
      return;
    }
    if (picked.length < 2) {
      toast.error("Pick at least 2 items for a combo");
      return;
    }
    setIsLoading(true);
    try {
      await menuApi.createItem(storeId, {
        name: name.trim(),
        price: Number(price),
        category,
        description: description.trim() || `Combo: ${items.filter((i) => picked.includes(i._id)).map((i) => i.name).join(" + ")}`,
        status: true,
        image: imageUrl || undefined,
        store: storeId,
        is_combo: true,
        combo_items: picked,
      });
      toast.success("Combo added successfully");
      onSuccess();
      onClose();
      setName(""); setPrice(""); setCategory(""); setDescription(""); setImageUrl(""); setPicked([]);
    } catch (err) {
      const message = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to add combo";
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
          <h2 className="text-lg font-semibold text-heading">Add Combo</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Combo name *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Family Combo Veg" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Pick items (min 2) *</label>
            <div className="max-h-44 overflow-y-auto border border-card-border rounded-lg divide-y divide-card-border">
              {items.filter((i) => !i.is_combo).map((i) => {
                const checked = picked.includes(i._id);
                return (
                  <div
                    key={i._id}
                    role="checkbox"
                    aria-checked={checked}
                    tabIndex={0}
                    onClick={() => togglePick(i._id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePick(i._id); } }}
                    className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-muted-bg"
                  >
                    <input type="checkbox" checked={checked} readOnly tabIndex={-1} className="w-4 h-4 accent-heading pointer-events-none" />
                    <span className="flex-1 text-sm text-heading truncate">{i.name}</span>
                    <span className="text-xs text-subtle">{formatCurrency(i.price)}</span>
                  </div>
                );
              })}
              {items.filter((i) => !i.is_combo).length === 0 && (
                <p className="px-3 py-4 text-sm text-subtle text-center">Add dishes first, then build a combo.</p>
              )}
            </div>
            {picked.length > 0 && (
              <p className="text-xs text-subtle mt-1.5">Picked {picked.length} items · separately {formatCurrency(pickedTotal)}</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Combo price *</label>
            <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" min="0" step="0.01" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Category *</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2.5 text-sm">
              <option value="">Select category</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.category_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Burger + Fries + 2 Coke" rows={2} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Combo image</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" />
              <span className="text-sm text-subtle">{uploading ? "Uploading..." : imageUrl ? "Change image" : "Upload image"}</span>
              <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
            {imageUrl && <img src={imageUrl} alt="Preview" className="mt-2 w-16 h-16 rounded-lg object-cover" />}
          </div>
          <button type="submit" disabled={isLoading || uploading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Adding..." : "Add Combo"}
          </button>
        </form>
      </div>
    </div>
  );
}
