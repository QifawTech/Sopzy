import { useState, useEffect } from "react";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { storeApi } from "@/lib/api";
import type { Store, StoreType } from "@/types";

interface EditStoreDialogProps {
  isOpen: boolean;
  store: Store | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditStoreDialog({ isOpen, store, onClose, onSuccess }: EditStoreDialogProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState<StoreType>("restaurant");
  const [status, setStatus] = useState(true);
  const [address, setAddress] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (store) {
      setName(store.name);
      setEmail(store.email);
      setPhone(store.phone);
      setType(store.type);
      setStatus(store.status);
      setAddress(store.address);
    }
  }, [store]);

  if (!isOpen || !store) return null;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await storeApi.update(store._id, { name, email, phone, type, status, address });
      toast.success("Store updated successfully");
      onSuccess();
      onClose();
    } catch {
      toast.error("Failed to update store");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Edit Store</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Phone</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as StoreType)} className="w-full px-3 py-2.5 text-sm">
              <option value="restaurant">Restaurant</option>
              <option value="tea_shop">Tea Shop</option>
              <option value="cafe">Cafe</option>
              <option value="theatre">Theatre</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="store-status" checked={status} onChange={(e) => setStatus(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="store-status" className="text-sm text-heading">Active</label>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Address</label>
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} className="w-full px-3 py-2.5 text-sm" />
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
