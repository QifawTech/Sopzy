import { useState, useEffect } from "react";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { menuApi } from "@/lib/api";
import type { MenuCategory } from "@/types";

interface EditCategoryDialogProps {
  isOpen: boolean;
  category: MenuCategory | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditCategoryDialog({ isOpen, category, onClose, onSuccess }: EditCategoryDialogProps) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (category) {
      setName(category.category_name);
      setStatus(category.status);
    }
  }, [category]);

  if (!isOpen || !category) return null;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Category name is required");
      return;
    }
    setIsLoading(true);
    try {
      await menuApi.updateCategory(category._id, { category_name: name.trim(), status });
      toast.success("Category updated successfully");
      onSuccess();
      onClose();
    } catch {
      toast.error("Failed to update category");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Edit Category</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Category Name *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Beverages" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="edit-category-status" checked={status} onChange={(e) => setStatus(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="edit-category-status" className="text-sm text-heading">Active</label>
          </div>
          <button type="submit" disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Updating..." : "Update Category"}
          </button>
        </form>
      </div>
    </div>
  );
}
