import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Loader2, Store as StoreIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { franchiseAdminApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import type { FranchiseCommissionRecord, FranchiseStore } from "@/types";
import { franchiseErrorMessage } from "./helpers";

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function planLabel(record?: FranchiseCommissionRecord, store?: FranchiseStore): string {
  if (record) {
    return record.commission_type === "slab"
      ? `Slab · ${record.percent}%`
      : `Fixed · ${record.percent}%`;
  }
  if (!store?.franchise_commission_type) return "—";
  if (store.franchise_commission_type === "slab") {
    const slabs = store.franchise_commission_slabs ?? [];
    if (slabs.length > 0) {
      return `Slab ${slabs[0].percent}%–${slabs[slabs.length - 1].percent}%`;
    }
    return "Slab";
  }
  return `Fixed · ${store.franchise_commission_percent ?? 0}%`;
}

interface StoreRow {
  store?: FranchiseStore;
  record?: FranchiseCommissionRecord;
}

export default function FranchiseDashboardPage() {
  const [month, setMonth] = useState(currentMonth());

  const {
    data: stores,
    isLoading: storesLoading,
    error: storesError,
  } = useQuery({
    queryKey: ["franchise-admin", "stores"],
    queryFn: franchiseAdminApi.getStores,
  });

  const {
    data,
    isLoading: commissionsLoading,
    isFetching,
    error: commissionsError,
  } = useQuery({
    queryKey: ["franchise-admin", "commissions", month, ""],
    queryFn: () => franchiseAdminApi.getCommissions({ month }),
    enabled: !!month,
  });

  const isLoading = storesLoading || commissionsLoading;
  const error = commissionsError || storesError;
  const summary = data?.summary;
  const items = data?.items ?? [];
  const storeList = stores ?? [];
  const activeStores = storeList.filter((store) => store.status).length;

  const rowMap = new Map<string, StoreRow>();
  for (const store of storeList) {
    rowMap.set(store._id, { store });
  }
  for (const record of items) {
    rowMap.set(record.store_id, { ...rowMap.get(record.store_id), record });
  }
  const rows = Array.from(rowMap.values()).sort((a, b) => {
    const diff = (b.record?.net_food_sales ?? 0) - (a.record?.net_food_sales ?? 0);
    if (diff !== 0) return diff;
    const aName = a.store?.name ?? a.record?.store_name ?? "";
    const bName = b.store?.name ?? b.record?.store_name ?? "";
    return aName.localeCompare(bName);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Dashboard</h1>
          <p className="text-sm text-subtle mt-1">
            Overview of your stores, sales and monthly commission.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isFetching && <Loader2 size={16} className="animate-spin text-subtle" />}
          <input
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-card-border bg-white text-heading"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load dashboard.")}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-card-border bg-white p-4">
              <p className="text-xs text-subtle">Stores</p>
              <p className="mt-1 text-xl font-semibold text-heading">{storeList.length}</p>
              <p className="text-xs text-subtle mt-1">{activeStores} active</p>
            </div>
            <div className="rounded-xl border border-card-border bg-white p-4">
              <p className="text-xs text-subtle">Net food sales</p>
              <p className="mt-1 text-xl font-semibold text-heading">
                {formatCurrency(summary?.net_food_sales ?? 0)}
              </p>
              <p className="text-xs text-subtle mt-1">
                POS {formatCurrency(summary?.pos_net_food_sales ?? 0)} · Sopzy {formatCurrency(summary?.sopzy_net_food_sales ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-card-border bg-white p-4">
              <p className="text-xs text-subtle">Commission</p>
              <p className="mt-1 text-xl font-semibold text-coral">
                {formatCurrency(summary?.commission_amount ?? 0)}
              </p>
              <p className="text-xs text-subtle mt-1">{summary?.stores_count ?? items.length} stores in report</p>
            </div>
            <div className="rounded-xl border border-card-border bg-white p-4">
              <p className="text-xs text-subtle">Orders</p>
              <p className="mt-1 text-xl font-semibold text-heading">{summary?.order_count ?? 0}</p>
              <p className="text-xs text-subtle mt-1">
                POS {items.reduce((sum, record) => sum + record.pos_order_count, 0)} · Sopzy{" "}
                {items.reduce((sum, record) => sum + record.sopzy_order_count, 0)}
              </p>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl border border-card-border bg-white p-10 text-center">
              <StoreIcon size={28} className="mx-auto text-subtle" />
              <p className="text-sm text-subtle mt-3">No stores are assigned to this franchise yet.</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-card-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted-bg text-subtle text-xs uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Store</th>
                      <th className="text-left px-4 py-3 font-medium">Status</th>
                      <th className="text-left px-4 py-3 font-medium">Plan</th>
                      <th className="text-right px-4 py-3 font-medium">POS net</th>
                      <th className="text-right px-4 py-3 font-medium">Sopzy net</th>
                      <th className="text-right px-4 py-3 font-medium">Net food sales</th>
                      <th className="text-right px-4 py-3 font-medium">Orders</th>
                      <th className="text-right px-4 py-3 font-medium">Commission</th>
                      <th className="text-right px-4 py-3 font-medium">View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-card-border">
                    {rows.map(({ store, record }) => {
                      const storeId = store?._id ?? record?.store_id ?? "";
                      const name = store?.name ?? record?.store_name ?? "-";
                      return (
                        <tr key={storeId} className="hover:bg-muted-bg/40">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {store?.logo ? (
                                <img
                                  src={store.logo}
                                  alt={name}
                                  className="w-8 h-8 rounded-lg object-cover border border-card-border shrink-0"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                                  <StoreIcon size={14} className="text-subtle" />
                                </div>
                              )}
                              {storeId ? (
                                <Link
                                  to={`/franchise-admin/stores/${storeId}`}
                                  className="font-medium text-heading hover:text-coral whitespace-nowrap"
                                >
                                  {name}
                                </Link>
                              ) : (
                                <span className="font-medium text-heading whitespace-nowrap">{name}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {store ? (
                              <span
                                className={`px-2.5 py-1 text-xs font-medium rounded-full whitespace-nowrap ${
                                  store.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
                                }`}
                              >
                                {store.status ? "Active" : "Inactive"}
                              </span>
                            ) : (
                              <span className="text-subtle">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-subtle whitespace-nowrap">
                            {planLabel(record, store)}
                          </td>
                          <td className="px-4 py-3 text-right text-subtle whitespace-nowrap">
                            {formatCurrency(record?.pos_net_food_sales ?? 0)}
                          </td>
                          <td className="px-4 py-3 text-right text-subtle whitespace-nowrap">
                            {formatCurrency(record?.sopzy_net_food_sales ?? 0)}
                          </td>
                          <td className="px-4 py-3 text-right text-heading whitespace-nowrap">
                            {formatCurrency(record?.net_food_sales ?? 0)}
                          </td>
                          <td className="px-4 py-3 text-right text-subtle">
                            {record?.order_count ?? 0}
                            <p className="text-[11px] text-subtle">
                              POS {record?.pos_order_count ?? 0} · Sopzy {record?.sopzy_order_count ?? 0}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-heading whitespace-nowrap">
                            {formatCurrency(record?.commission_amount ?? 0)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {storeId && (
                              <Link
                                to={`/franchise-admin/stores/${storeId}`}
                                className="inline-flex p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                                title="View store"
                              >
                                <Eye size={15} />
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
