import { useState, useEffect } from "react";
import { X, Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { menuApi } from "@/lib/api";
import type { MenuItem, MenuCategory } from "@/types";

interface EditItemDialogProps {
  isOpen: boolean;
  item: MenuItem | null;
  onClose: () => void;
  categories: MenuCategory[];
  onSuccess: () => void;
}

export function EditItemDialog({ isOpen, item, onClose, categories, onSuccess }: EditItemDialogProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState(true);
  const [imageBase64, setImageBase64] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (item) {
      setName(item.name);
      setPrice(String(item.price));
      setCategory(item.category);
      setStatus(item.status);
      setImageBase64(item.image || "");
    }
  }, [item]);

  if (!isOpen || !item) return null;

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setImageBase64(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim() || !price || !category) {
      toast.error("Please fill all required fields");
      return;
    }
    setIsLoading(true);
    try {
      await menuApi.updateItem(item._id, {
        name: name.trim(),
        price: Number(price),
        category,
        status,
        image: imageBase64 || undefined,
      });
      toast.success("Item updated successfully");
      onSuccess();
      onClose();
    } catch {
      toast.error("Failed to update item");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Edit Menu Item</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Name *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Category *</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2.5 text-sm">
              <option value="">Select category</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.category_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Price *</label>
            <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} min="0" step="0.01" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="edit-status" checked={status} onChange={(e) => setStatus(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="edit-status" className="text-sm text-heading">Active</label>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Image</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" />
              <span className="text-sm text-subtle">Change image</span>
              <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>
            {imageBase64 && <img src={imageBase64} alt="Preview" className="mt-2 w-16 h-16 rounded-lg object-cover" />}
          </div>
          <button type="submit" disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>
    </div>
  );
}
