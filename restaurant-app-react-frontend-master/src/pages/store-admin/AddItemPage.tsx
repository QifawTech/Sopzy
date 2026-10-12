import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { toast } from "sonner";
import { handleImageUpload } from "@/lib/upload";
import { menuApi } from "@/lib/api";
import type { MenuCategory } from "@/types";

export default function AddItemPage() {
  const navigate = useNavigate();
  const storeId = localStorage.getItem("store_id") || "";
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState(true);
  const [imageBase64, setImageBase64] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (storeId) {
      menuApi.getCategories(storeId, 1, 100).then((r) => setCategories(r.items)).catch(() => {});
    }
  }, [storeId]);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleImageUpload(file, setUploading);
    if (url) setImageBase64(url);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim() || !price || !category) {
      toast.error("Please fill all required fields");
      return;
    }
    setIsLoading(true);
    try {
      await menuApi.createItem(storeId, { name: name.trim(), price: Number(price), category, status, image: imageBase64 || undefined, store: storeId });
      toast.success("Item added successfully");
      navigate("/store-admin/catalog/menu");
    } catch {
      toast.error("Failed to add item");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Catalog", path: "/store-admin/catalog/menu" }, { label: "Add Item" }]} />
      <h1 className="text-2xl font-semibold text-heading">Add Menu Item</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-card-border p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-heading mb-1.5">Name *</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" className="w-full px-3 py-2.5 text-sm" />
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
          <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" min="0" step="0.01" className="w-full px-3 py-2.5 text-sm" />
        </div>
        <div className="flex items-center gap-2">
          <input type="checkbox" id="add-status" checked={status} onChange={(e) => setStatus(e.target.checked)} className="w-4 h-4" />
          <label htmlFor="add-status" className="text-sm text-heading">Active</label>
        </div>
        <div>
          <label className="block text-sm font-medium text-heading mb-1.5">Image</label>
          <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
            <Upload size={16} className="text-subtle" /><span className="text-sm text-subtle">{imageBase64 ? "Change image" : "Upload image"}</span>
            <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
          </label>
          {imageBase64 && <img src={imageBase64} alt="Preview" className="mt-2 w-16 h-16 rounded-lg object-cover" />}
        </div>
                  <button type="submit" disabled={isLoading || uploading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
          {isLoading ? "Adding..." : "Add Item"}
        </button>
      </form>
    </div>
  );
}
