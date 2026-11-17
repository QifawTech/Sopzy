import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { referralsApi } from "@/lib/api";
import type { ReferralRecord } from "@/lib/api";

const money = (value: number): string =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const when = (value: string | null): string => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function ReferralsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["referrals", "admin"],
    queryFn: referralsApi.get,
  });

  const [bonus, setBonus] = useState("100");
  const [deliveries, setDeliveries] = useState("1");

  useEffect(() => {
    if (!data) return;
    setBonus(String(data.settings.bonus_amount));
    setDeliveries(String(data.settings.required_deliveries));
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      referralsApi.saveSettings({
        bonus_amount: Number(bonus),
        required_deliveries: Number(deliveries),
      }),
    onSuccess: () => {
      toast.success("Referral settings saved");
      queryClient.invalidateQueries({ queryKey: ["referrals"] });
    },
    onError: () => toast.error("Failed to save referral settings"),
  });

  const payMutation = useMutation({
    mutationFn: (record: ReferralRecord) => {
      const transferRef = window.prompt(
        `Mark ${money(record.amount)} paid to ${record.referrer_name}.\nUPI / UTR reference (optional):`,
        "",
      );
      if (transferRef === null) return Promise.reject(new Error("cancelled"));
      return referralsApi.markPaid(record.id, {
        transfer_ref: transferRef.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Referral marked paid");
      queryClient.invalidateQueries({ queryKey: ["referrals"] });
    },
    onError: (error) => {
      if ((error as Error).message !== "cancelled") {
        toast.error("Failed to mark referral paid");
      }
    },
  });

  const save = (): void => {
    const amount = Number(bonus);
    const count = Number(deliveries);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("Bonus must be 0 or more");
      return;
    }
    if (!Number.isInteger(count) || count < 1) {
      toast.error("Required deliveries must be 1 or more");
      return;
    }
    saveMutation.mutate();
  };

  const summary = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Referrals" }]} />
      <div>
        <h1 className="text-2xl font-semibold text-heading">Rider referrals</h1>
        <p className="text-sm text-subtle mt-1">
          Set the bonus and required deliveries. Riders share their code; the bonus unlocks after the new rider finishes the required deliveries.
        </p>
      </div>

      <div className="rounded-xl border border-card-border bg-white p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-subtle mb-1">
              Bonus amount (₹)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={bonus}
              onChange={(event) => setBonus(event.target.value)}
              className="w-40 rounded-lg border border-card-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-subtle mb-1">
              Deliveries required
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={deliveries}
              onChange={(event) => setDeliveries(event.target.value)}
              className="w-40 rounded-lg border border-card-border px-3 py-2 text-sm"
            />
          </div>
          <button
            onClick={save}
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-coral px-4 py-2 text-sm font-medium text-white hover:bg-coral-hover disabled:opacity-60"
          >
            {saveMutation.isPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save settings
          </button>
          {isLoading && <Loader2 size={16} className="animate-spin text-subtle" />}
        </div>
        <p className="mt-3 text-xs text-subtle">
          Changes apply to new referrals. Existing referrals keep the amount saved when they were created.
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Invited riders</p>
            <p className="mt-1 text-xl font-semibold text-heading">{summary.invited}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Qualified</p>
            <p className="mt-1 text-xl font-semibold text-heading">{summary.qualified}</p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Pending payout</p>
            <p className="mt-1 text-xl font-semibold text-warning">
              {money(summary.pending_amount)}
            </p>
          </div>
          <div className="rounded-xl border border-card-border bg-white p-4">
            <p className="text-xs text-subtle">Paid</p>
            <p className="mt-1 text-xl font-semibold text-success">
              {money(summary.paid_amount)}
            </p>
            <p className="text-xs text-subtle mt-1">{summary.paid_count} referrals</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-card-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted-bg text-subtle text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Date</th>
                <th className="text-left px-4 py-3 font-medium">Rider who shared</th>
                <th className="text-left px-4 py-3 font-medium">New rider</th>
                <th className="text-left px-4 py-3 font-medium">Progress</th>
                <th className="text-right px-4 py-3 font-medium">Bonus</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {items.map((row) => (
                <tr key={row.id} className="hover:bg-muted-bg/40">
                  <td className="px-4 py-3 text-subtle whitespace-nowrap">
                    {when(row.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-heading">{row.referrer_name}</p>
                    <p className="text-xs text-subtle font-mono">{row.code}</p>
                  </td>
                  <td className="px-4 py-3 text-heading">{row.referred_name}</td>
                  <td className="px-4 py-3 text-subtle">
                    {row.completed_deliveries}/{row.required_deliveries} deliveries
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-heading whitespace-nowrap">
                    {money(row.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        row.status === "paid"
                          ? "bg-success/10 text-success"
                          : row.status === "qualified"
                            ? "bg-warning/10 text-warning"
                            : "bg-muted-bg text-subtle"
                      }`}
                    >
                      {row.status}
                    </span>
                    {row.transfer_ref && (
                      <p className="text-xs text-subtle mt-1">UTR {row.transfer_ref}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.status === "qualified" ? (
                      <button
                        onClick={() => payMutation.mutate(row)}
                        disabled={payMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-coral text-white text-xs font-medium hover:bg-coral-hover disabled:opacity-60"
                      >
                        <CheckCircle2 size={14} /> Mark paid
                      </button>
                    ) : (
                      <span className="text-xs text-subtle">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items.length === 0 && (
          <p className="text-sm text-subtle text-center py-10">
            No referrals yet.
          </p>
        )}
      </div>
    </div>
  );
}
