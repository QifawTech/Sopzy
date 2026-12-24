import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Eye, Loader2, Plus, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { franchiseApi } from "@/lib/api";
import type { Franchise } from "@/types";

export default function FranchisesPage() {
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["franchises", search.trim()],
    queryFn: () => franchiseApi.list({ limit: 100, search: search.trim() || undefined }),
  });

  const franchises = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Franchises" }]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Franchises</h1>
          <p className="text-sm text-subtle mt-1">
            Franchise owners get read-only access to their stores, reports and monthly commissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/franchise-commissions" className="px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors">
            Commission Ledger
          </Link>
          <Link to="/admin/franchise/create" className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
            <Plus size={16} /> New Franchise
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search franchise, owner or username"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading"
          />
        </div>
        {search && (
          <button onClick={() => setSearch("")} className="text-xs text-coral hover:underline">Clear</button>
        )}
        {isLoading && <Loader2 size={16} className="animate-spin text-subtle" />}
      </div>

      <div className="bg-white rounded-xl border border-card-border">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Franchise</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Owner</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Phone</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Admin username</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Stores</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {franchises.map((franchise: Franchise) => (
                <tr key={franchise.id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      {franchise.logo ? (
                        <img
                          src={franchise.logo}
                          alt={franchise.name}
                          className="w-9 h-9 rounded-lg object-cover border border-card-border shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                          <Building2 size={16} className="text-subtle" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link to={`/admin/franchise/${franchise.id}`} className="text-sm font-medium text-heading hover:text-coral">
                          {franchise.name}
                        </Link>
                        {franchise.email && <p className="text-xs text-subtle">{franchise.email}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-subtle">{franchise.owner_name || "-"}</td>
                  <td className="px-5 py-3.5 text-sm text-subtle">{franchise.phone || "-"}</td>
                  <td className="px-5 py-3.5 text-sm text-subtle">{franchise.admin_username}</td>
                  <td className="px-5 py-3.5 text-sm text-subtle">{franchise.store_count ?? 0}</td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${franchise.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                      {franchise.status ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link to={`/admin/franchise/${franchise.id}`} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors inline-flex" title="View franchise">
                      <Eye size={16} />
                    </Link>
                  </td>
                </tr>
              ))}
              {!isLoading && franchises.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-subtle text-sm">
                    {search ? "No franchises match your search." : "No franchises yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-card-border text-xs text-subtle">
          {total} franchise{total === 1 ? "" : "s"}
        </div>
      </div>

    </div>
  );
}
