import { Link } from "react-router-dom";
import { Eye, Loader2, Store as StoreIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { franchiseAdminApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { FranchiseStore } from "@/types";
import { franchiseErrorMessage } from "./helpers";

function commissionLabel(store: FranchiseStore): string {
  if (!store.franchise_id) return "Independent";
  if (store.franchise_commission_type === "slab") {
    const slabs = store.franchise_commission_slabs ?? [];
    if (!slabs.length) return "Slab commission";
    return `Slab ${slabs[0].percent}%–${slabs[slabs.length - 1].percent}%`;
  }
  return `Fixed ${store.franchise_commission_percent ?? 0}% per order`;
}

export default function StoresPage() {
  const { data: profile } = useQuery({
    queryKey: ["franchise-admin", "profile"],
    queryFn: franchiseAdminApi.getProfile,
  });

  const { data: stores, isLoading, error } = useQuery({
    queryKey: ["franchise-admin", "stores"],
    queryFn: franchiseAdminApi.getStores,
  });

  const list = stores ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-heading">{profile?.name || "My Stores"}</h1>
        <p className="text-sm text-subtle mt-1">
          Read-only access to your franchise stores, reports and commissions.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load stores.")}
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-xl border border-card-border bg-white p-10 text-center">
          <StoreIcon size={28} className="mx-auto text-subtle" />
          <p className="text-sm text-subtle mt-3">No stores are assigned to this franchise yet.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-card-border">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-card-border">
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Store</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Type</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Phone</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Address</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Commission</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Created</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                  <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((store) => (
                  <tr key={store._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        {store.logo ? (
                          <img src={store.logo} alt={store.name} className="w-9 h-9 rounded-lg object-cover border border-card-border shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                            <StoreIcon size={16} className="text-subtle" />
                          </div>
                        )}
                        <Link to={`/franchise-admin/stores/${store._id}`} className="text-sm font-medium text-heading hover:text-coral transition-colors">
                          {store.name}
                        </Link>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-subtle capitalize">{store.type.replace("_", " ")}</td>
                    <td className="px-5 py-3.5 text-sm text-subtle">{store.phone || "-"}</td>
                    <td className="px-5 py-3.5 text-sm text-subtle">
                      <p className="max-w-[220px] truncate" title={store.address || undefined}>{store.address || "-"}</p>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-subtle whitespace-nowrap">{commissionLabel(store)}</td>
                    <td className="px-5 py-3.5 text-sm text-subtle whitespace-nowrap">{formatDate(store.created_at)}</td>
                    <td className="px-5 py-3.5">
                      <span className={`px-2.5 py-1 text-xs font-medium rounded-full whitespace-nowrap ${store.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                        {store.status ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to={`/franchise-admin/stores/${store._id}`}
                        className="inline-flex p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                        title="View store"
                      >
                        <Eye size={16} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
