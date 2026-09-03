import { Link } from "react-router-dom";
import { Eye } from "lucide-react";
import type { Store } from "@/types";

interface StoresTableProps {
  stores: Store[];
  onEdit: (store: Store) => void;
}

export function StoresTable({ stores }: StoresTableProps) {
  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Name</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Phone</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Type</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {stores.map((store) => (
              <tr key={store._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5 text-sm font-medium text-heading">{store.name}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{store.phone}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{store.type}</td>
                <td className="px-5 py-3.5">
                  <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${store.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                    {store.status ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Link to={`/admin/store/${store._id}`} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"><Eye size={16} /></Link>
                  </div>
                </td>
              </tr>
            ))}
            {stores.length === 0 && (
              <tr><td colSpan={5} className="px-5 py-8 text-center text-subtle text-sm">No stores found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
