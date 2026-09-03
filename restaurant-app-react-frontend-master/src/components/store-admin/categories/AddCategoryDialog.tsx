import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { menuApi } from "@/lib/api";

interface AddCategoryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  onSuccess: () => void;
}

export function AddCategoryDialog({ isOpen, onClose, storeId, onSuccess }: AddCategoryDialogProps) {
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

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
      onSuccess();
      onClose();
      setName("");
    } catch {
      toast.error("Failed to add category");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Add Category</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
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
    </div>
  );
}
