import { Link } from "react-router-dom";
import { Eye, Store as StoreIcon, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Store } from "@/types";
import { storeApi } from "@/lib/api";

interface StoresTableProps {
  stores: Store[];
  onEdit: (store: Store) => void;
  onDeleted?: () => void;
}

export function StoresTable({ stores, onDeleted }: StoresTableProps) {
  const handleDelete = async (store: Store): Promise<void> => {
    if (!confirm(`Delete "${store.name}"? This will also delete its admin user. This cannot be undone.`)) return;
    try {
      await storeApi.delete(store._id);
      toast.success("Store deleted");
      onDeleted?.();
    } catch (err) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to delete store";
      toast.error(msg);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Name</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Phone</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Type</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Franchise</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {stores.map((store) => (
              <tr key={store._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    {store.logo ? (
                      <img
                        src={store.logo}
                        alt={store.name}
                        className="w-9 h-9 rounded-lg object-cover border border-card-border shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                        <StoreIcon size={16} className="text-subtle" />
                      </div>
                    )}
                    <span className="text-sm font-medium text-heading">{store.name}</span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-sm text-subtle">{store.phone}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{store.type}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{store.franchise_name || "Independent"}</td>
                <td className="px-5 py-3.5">
                  <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${store.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                    {store.status ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Link to={`/admin/store/${store._id}`} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"><Eye size={16} /></Link>
                    <button onClick={() => handleDelete(store)} className="p-1.5 text-subtle hover:text-danger hover:bg-red-50 rounded-md transition-colors" title="Delete store"><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {stores.length === 0 && (
              <tr><td colSpan={6} className="px-5 py-8 text-center text-subtle text-sm">No stores found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
