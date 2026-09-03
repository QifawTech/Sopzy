import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { toast } from "sonner";
import { menuApi } from "@/lib/api";

export default function AddCategoryPage() {
  const navigate = useNavigate();
  const storeId = localStorage.getItem("store_id") || "";
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Category name is required");
      return;
    }
    setIsLoading(true);
    try {
      await menuApi.createCategory(storeId, { category_name: name.trim() });
      toast.success("Category added successfully");
      navigate("/store-admin/catalog/category");
    } catch {
      toast.error("Failed to add category");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Catalog", path: "/store-admin/catalog/category" }, { label: "Add Category" }]} />
      <h1 className="text-2xl font-semibold text-heading">Add Category</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-card-border p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-heading mb-1.5">Category Name *</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Beverages" className="w-full px-3 py-2.5 text-sm" />
        </div>
        <button type="submit" disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
          {isLoading ? "Adding..." : "Add Category"}
        </button>
      </form>
    </div>
  );
}
