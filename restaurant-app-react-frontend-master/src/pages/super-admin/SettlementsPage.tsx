import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { SettlementTable } from "@/components/settlements/SettlementTable";
import { settlementsApi } from "@/lib/api";
import type { SettlementFilters, SettlementRecord } from "@/lib/api";

const money = (value: number): string =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

type KindTab = "all" | "store" | "rider";

export default function SettlementsPage() {
  const [kindTab, setKindTab] = useState<KindTab>("all");
  const [status, setStatus] = useState<"" | "pending" | "paid">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const queryClient = useQueryClient();

  const filters: SettlementFilters = {
    limit: 200,
    ...(kindTab !== "all" ? { kind: kindTab } : {}),
    ...(status ? { status } : {}),
    ...(fromDate ? { from_date: fromDate } : {}),
    ...(toDate ? { to_date: toDate } : {}),
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["settlements", "admin", filters],
    queryFn: () => settlementsApi.admin(filters),
  });

  const payMutation = useMutation({
    mutationFn: ({
      record,
      transferRef,
      notes,
    }: {
      record: SettlementRecord;
      transferRef: string;
      notes: string;
    }) =>
      settlementsApi.markPaid(record.id, {
        transfer_ref: transferRef || undefined,
        notes: notes || undefined,
      }),
    onSuccess: () => {
      toast.success("Settlement marked paid");
      queryClient.invalidateQueries({ queryKey: ["settlements"] });
    },
    onError: () => toast.error("Failed to mark settlement paid"),
  });

  const summary = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Settlements" }]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Settlements</h1>
          <p className="text-sm text-subtle mt-1">
            Exact split for every order: store, rider and Sopzy.
          </p>
        </div>
        {isFetching && <Loader2 size={18} className="animate-spin text-subtle" />}
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Store payouts</p>
            <p className="mt-1 text-xl font-semibold text-heading">{money(summary.store_payable)}</p>
            <p className="text-xs text-subtle mt-1">After commission and transfers</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Rider payouts</p>
            <p className="mt-1 text-xl font-semibold text-heading">{money(summary.rider_payable)}</p>
            <p className="text-xs text-subtle mt-1">After commission and TDS</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Sopzy commission</p>
            <p className="mt-1 text-xl font-semibold text-success">
              {money(summary.sopzy_commission)}
            </p>
            <p className="text-xs text-subtle mt-1">Store + rider commission, incl. GST</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Transfer fees</p>
            <p className="mt-1 text-xl font-semibold text-heading">
              {money(summary.transfer_fees)}
            </p>
            <p className="text-xs text-subtle mt-1">
              {summary.pending} pending · {summary.paid} paid
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "store", "rider"] as KindTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setKindTab(tab)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium capitalize ${
              kindTab === tab
                ? "bg-coral text-white"
                : "bg-white border border-card-border text-heading hover:bg-muted-bg"
            }`}
          >
            {tab === "all" ? "All" : tab === "store" ? "Stores" : "Riders"}
          </button>
        ))}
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
        <SettlementTable
          items={items}
          admin
          onMarkPaid={(record, transferRef, notes) =>
            payMutation.mutateAsync({ record, transferRef, notes }).then(() => undefined)
          }
        />
      )}
    </div>
  );
}
