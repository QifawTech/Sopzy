import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Search, Eye } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { Pagination } from "@/components/shared/Pagination";
import { adminCustomerApi } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import { DEFAULT_PAGE_SIZE } from "@/lib/queries";
import { formatDate } from "@/lib/utils";
import type { AdminCustomer } from "@/types";

export default function CustomersPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-customers", page, pageSize, query],
    queryFn: () => adminCustomerApi.getAll(page, pageSize, query || undefined),
  });

  const customers = data?.items ?? [];
  const total = data?.total ?? 0;

  const onSearch = (): void => {
    setPage(1);
    setQuery(search.trim());
    queryClient.invalidateQueries({ queryKey: ["admin-customers"] });
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Customers" }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Customers</h1>
          <p className="text-sm text-subtle mt-1">{total} total app customers</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") onSearch(); }}
              placeholder="Name, phone, email..."
              className="pl-9 pr-3 py-2.5 text-sm rounded-lg border border-card-border w-64"
            />
          </div>
          <button
            onClick={onSearch}
            className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors"
          >
            <Search size={16} /> Search
          </button>
        </div>
      </div>

      {isLoading && customers.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : customers.length === 0 ? (
        <p className="text-sm text-subtle text-center py-10">No customers found</p>
      ) : (
        <div className="bg-white rounded-xl border border-card-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-card-border">
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Profile</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Name</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Phone</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Email</th>
                  <th className="text-left text-xs font-medium text-subtle px-5 py-3">Joined</th>
                  <th className="text-right text-xs font-medium text-subtle px-5 py-3">View</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c: AdminCustomer) => (
                  <tr key={c.id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                    <td className="px-5 py-3.5">
                      {c.profile_image ? (
                        <img src={c.profile_image} alt={c.name || c.username} className="w-9 h-9 rounded-full object-cover" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-muted-bg flex items-center justify-center shrink-0">
                          <span className="text-sm font-bold text-subtle">{(c.name || c.username).charAt(0).toUpperCase()}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-heading">{c.name || c.username}</td>
                    <td className="px-5 py-3.5 text-sm text-subtle">{c.phone || "-"}</td>
                    <td className="px-5 py-3.5 text-sm text-subtle">{c.email}</td>
                    <td className="px-5 py-3.5 text-sm text-subtle">{c.created_at ? formatDate(c.created_at) : "-"}</td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => navigate(`/admin/customers/${c.id}`)}
                        className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Pagination page={page} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
    </div>
  );
}
