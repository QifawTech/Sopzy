import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Store as StoreIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { franchiseAdminApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { franchiseErrorMessage } from "./helpers";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function CommissionsPage() {
  const [month, setMonth] = useState(currentMonth());
  const [storeId, setStoreId] = useState("");

  const { data: stores } = useQuery({
    queryKey: ["franchise-admin", "stores"],
    queryFn: franchiseAdminApi.getStores,
  });

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["franchise-admin", "commissions", month, storeId],
    queryFn: () =>
      franchiseAdminApi.getCommissions({
        month,
        ...(storeId ? { store_id: storeId } : {}),
      }),
    enabled: !!month,
  });

  const summary = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Commissions</h1>
          <p className="text-sm text-subtle mt-1">
            Monthly franchise commission calculated on net food sales across your stores.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isFetching && <Loader2 size={16} className="animate-spin text-subtle" />}
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading"
          />
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading"
          >
            <option value="">All stores</option>
            {(stores ?? []).map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load commissions.")}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Net food sales</p>
            <p className="mt-1 text-xl font-semibold text-heading">{formatCurrency(summary.net_food_sales)}</p>
            <p className="text-xs text-subtle mt-1">{summary.order_count} orders</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Commission</p>
            <p className="mt-1 text-xl font-semibold text-coral">{formatCurrency(summary.commission_amount)}</p>
            <p className="text-xs text-subtle mt-1">{summary.stores_count} store{summary.stores_count === 1 ? "" : "s"}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">POS net food sales</p>
            <p className="mt-1 text-lg font-semibold text-heading">{formatCurrency(summary.pos_net_food_sales)}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Sopzy net food sales</p>
            <p className="mt-1 text-lg font-semibold text-heading">{formatCurrency(summary.sopzy_net_food_sales)}</p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-card-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted-bg text-subtle text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Store</th>
                  <th className="text-left px-4 py-3 font-medium">Month</th>
                  <th className="text-left px-4 py-3 font-medium">Plan</th>
                  <th className="text-right px-4 py-3 font-medium">POS net</th>
                  <th className="text-right px-4 py-3 font-medium">Sopzy net</th>
                  <th className="text-right px-4 py-3 font-medium">Net food sales</th>
                  <th className="text-right px-4 py-3 font-medium">Orders</th>
                  <th className="text-right px-4 py-3 font-medium">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {items.map((record) => (
                  <tr key={record.id} className="hover:bg-muted-bg/40">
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
                        <Link to={`/franchise-admin/stores/${record.store_id}`} className="font-medium text-heading hover:text-coral">
                          {record.store_name}
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-subtle">{record.month}</td>
                    <td className="px-4 py-3 text-subtle">
                      {record.commission_type === "slab"
                        ? `Slab · ${record.percent}%`
                        : `Fixed · ${record.percent}% per order`}
                      {record.commission_type === "slab" && record.slabs_snapshot.length > 0 && (
                        <p className="text-[11px] text-subtle mt-0.5">
                          {record.slabs_snapshot.map((s) => `${s.percent}%`).join(" / ")}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-subtle whitespace-nowrap">{formatCurrency(record.pos_net_food_sales)}</td>
                    <td className="px-4 py-3 text-right text-subtle whitespace-nowrap">{formatCurrency(record.sopzy_net_food_sales)}</td>
                    <td className="px-4 py-3 text-right text-heading whitespace-nowrap">{formatCurrency(record.net_food_sales)}</td>
                    <td className="px-4 py-3 text-right text-subtle">
                      {record.order_count}
                      <p className="text-[11px] text-subtle">POS {record.pos_order_count} · Sopzy {record.sopzy_order_count}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-heading whitespace-nowrap">{formatCurrency(record.commission_amount)}</td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-subtle">No commissions for this month.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
