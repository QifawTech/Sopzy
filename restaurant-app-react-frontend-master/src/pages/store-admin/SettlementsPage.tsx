import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { SettlementTable } from "@/components/settlements/SettlementTable";
import { settlementsApi } from "@/lib/api";
import type { SettlementFilters } from "@/lib/api";

const money = (value: number): string =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function StoreSettlementsPage() {
  const [status, setStatus] = useState<"" | "pending" | "paid">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filters: SettlementFilters = {
    limit: 200,
    ...(status ? { status } : {}),
    ...(fromDate ? { from_date: fromDate } : {}),
    ...(toDate ? { to_date: toDate } : {}),
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["settlements", "store", filters],
    queryFn: () => settlementsApi.store(filters),
  });

  const summary = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: localStorage.getItem("store_name") || "Store" },
          { label: "Settlements" },
        ]}
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Settlements</h1>
          <p className="text-sm text-subtle mt-1">
            What you receive after commission, transfer fee and refunds.
          </p>
        </div>
        {isFetching && <Loader2 size={18} className="animate-spin text-subtle" />}
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Your payout</p>
            <p className="mt-1 text-xl font-semibold text-heading">{money(summary.store_payable)}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Sopzy commission</p>
            <p className="mt-1 text-xl font-semibold text-heading">
              {money(summary.sopzy_commission)}
            </p>
            <p className="text-xs text-subtle mt-1">Including GST on commission</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Records</p>
            <p className="mt-1 text-xl font-semibold text-heading">{summary.records}</p>
            <p className="text-xs text-subtle mt-1">
              {summary.pending} pending · {summary.paid} paid
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as "" | "pending" | "paid")}
          className="px-3 py-1.5 rounded-lg border border-card-border bg-white text-sm text-heading"
        >
          <option value="">All status</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="px-3 py-1.5 rounded-lg border border-card-border bg-white text-sm text-heading"
        />
        <span className="text-sm text-subtle">to</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="px-3 py-1.5 rounded-lg border border-card-border bg-white text-sm text-heading"
        />
        {(fromDate || toDate || status) && (
          <button
            onClick={() => {
              setFromDate("");
              setToDate("");
              setStatus("");
            }}
            className="text-xs text-coral hover:underline"
          >
            Clear
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-heading" />
        </div>
      ) : (
        <SettlementTable items={items} />
      )}
    </div>
  );
}
