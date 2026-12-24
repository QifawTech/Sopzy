import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, Store as StoreIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { franchiseApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function FranchiseCommissionsPage() {
  const [searchParams] = useSearchParams();
  const [month, setMonth] = useState(currentMonth);
  const [franchiseId, setFranchiseId] = useState(searchParams.get("franchise_id") ?? "");
  const [storeId, setStoreId] = useState("");

  const monthValid = /^\d{4}-\d{2}$/.test(month);

  const { data: franchisesData } = useQuery({
    queryKey: ["franchises", ""],
    queryFn: () => franchiseApi.list({ limit: 100 }),
  });
  const franchises = franchisesData?.items ?? [];

  const { data: selectedFranchise } = useQuery({
    queryKey: ["franchise", franchiseId],
    queryFn: () => franchiseApi.get(franchiseId),
    enabled: !!franchiseId,
  });

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["franchise-commissions", "admin", month, franchiseId, storeId],
    queryFn: () =>
      franchiseApi.commissions({
        month,
        franchise_id: franchiseId || undefined,
        store_id: storeId || undefined,
      }),
    enabled: monthValid,
  });

  const summary = data?.summary;
  const items = data?.items ?? [];
  const franchiseNames = new Map(franchises.map((f) => [f.id, f.name]));

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Franchises", path: "/admin/franchises" }, { label: "Commissions" }]} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Franchise Commissions</h1>
          <p className="text-sm text-subtle mt-1">
            Monthly commission ledger calculated from net food sales (excluding GST, delivery and gateway fees).
          </p>
        </div>
        {isFetching && <Loader2 size={18} className="animate-spin text-subtle" />}
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-card-border bg-white p-4">
        <div>
          <label className="block text-xs font-medium text-subtle mb-1">Month</label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-subtle mb-1">Franchise</label>
          <select
            value={franchiseId}
            onChange={(e) => {
              setFranchiseId(e.target.value);
              setStoreId("");
            }}
            className="px-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading min-w-48"
          >
            <option value="">All franchises</option>
            {franchises.map((franchise) => (
              <option key={franchise.id} value={franchise.id}>{franchise.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-subtle mb-1">Store</label>
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            disabled={!franchiseId}
            className="px-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading min-w-48 disabled:opacity-50"
          >
            <option value="">All stores</option>
            {(selectedFranchise?.stores ?? []).map((store) => (
              <option key={store._id} value={store._id}>{store.name}</option>
            ))}
          </select>
        </div>
      </div>

      {!monthValid && (
        <div className="rounded-xl border border-card-border bg-white p-6 text-sm text-subtle">
          Select a month to view commissions.
        </div>
      )}

      {monthValid && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Could not load commissions. Check the selected franchise and month.
        </div>
      )}

      {monthValid && summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Commission payable</p>
            <p className="mt-1 text-xl font-semibold text-heading">{formatCurrency(summary.commission_amount)}</p>
            <p className="text-xs text-subtle mt-1">{summary.month}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Net food sales</p>
            <p className="mt-1 text-xl font-semibold text-heading">{formatCurrency(summary.net_food_sales)}</p>
            <p className="text-xs text-subtle mt-1">{summary.stores_count} store{summary.stores_count === 1 ? "" : "s"}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">POS net sales</p>
            <p className="mt-1 text-xl font-semibold text-heading">{formatCurrency(summary.pos_net_food_sales)}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Sopzy net sales</p>
            <p className="mt-1 text-xl font-semibold text-heading">{formatCurrency(summary.sopzy_net_food_sales)}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Eligible orders</p>
            <p className="mt-1 text-xl font-semibold text-heading">{summary.order_count}</p>
          </div>
        </div>
      )}

      {monthValid && isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : monthValid ? (
        <div className="bg-white rounded-xl border border-card-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted-bg text-subtle text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Store</th>
                  <th className="text-left px-4 py-3 font-medium">Franchise</th>
                  <th className="text-left px-4 py-3 font-medium">Rate</th>
                  <th className="text-right px-4 py-3 font-medium">Net food sales</th>
                  <th className="text-right px-4 py-3 font-medium">POS / Sopzy</th>
                  <th className="text-right px-4 py-3 font-medium">Orders</th>
                  <th className="text-right px-4 py-3 font-medium">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {items.map((record) => (
                  <tr key={record.id} className="hover:bg-muted-bg/40 align-top">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {record.store_logo ? (
                          <img
                            src={record.store_logo}
                            alt={record.store_name}
                            className="w-9 h-9 rounded-lg object-cover border border-card-border shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                            <StoreIcon size={16} className="text-subtle" />
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-heading">{record.store_name}</p>
                          <p className="text-xs text-subtle">{record.month}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-subtle">{franchiseNames.get(record.franchise_id) || "-"}</td>
                    <td className="px-4 py-3">
                      <p className="text-heading capitalize">
                        {record.commission_type === "slab" ? `Slab ${record.percent}%` : `Fixed ${record.percent}%`}
                      </p>
                      {record.commission_type === "slab" && (record.slabs_snapshot?.length ?? 0) > 0 && (
                        <p className="text-xs text-subtle mt-0.5">
                          {record.slabs_snapshot.map((s, i) => (
                            <span key={i}>
                              {i > 0 ? " · " : ""}
                              {formatCurrency(s.min_amount)}–{s.max_amount === null ? "∞" : formatCurrency(s.max_amount)} @ {s.percent}%
                            </span>
                          ))}
                        </p>
                      )}
                      {record.commission_type === "fixed" && (
                        <p className="text-xs text-subtle mt-0.5">Per order</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-heading whitespace-nowrap">{formatCurrency(record.net_food_sales)}</td>
                    <td className="px-4 py-3 text-right text-xs text-subtle whitespace-nowrap">
                      <div>POS {formatCurrency(record.pos_net_food_sales)}</div>
                      <div>Sopzy {formatCurrency(record.sopzy_net_food_sales)}</div>
                    </td>
                    <td className="px-4 py-3 text-right text-subtle whitespace-nowrap">
                      <div>{record.order_count}</div>
                      <div className="text-xs">POS {record.pos_order_count} · Sopzy {record.sopzy_order_count}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-heading whitespace-nowrap">{formatCurrency(record.commission_amount)}</td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-subtle">
                      No franchise stores with commission configured for this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
