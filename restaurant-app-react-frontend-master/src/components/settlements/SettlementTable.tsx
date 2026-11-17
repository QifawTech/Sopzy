import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { SettlementRecord } from "@/lib/api";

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

interface Props {
  items: SettlementRecord[];
  admin?: boolean;
  onMarkPaid?: (record: SettlementRecord, transferRef: string, notes: string) => Promise<void>;
}

export function SettlementTable({ items, admin = false, onMarkPaid }: Props) {
  const [paying, setPaying] = useState<SettlementRecord | null>(null);
  const [transferRef, setTransferRef] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const openPay = (record: SettlementRecord): void => {
    if (!onMarkPaid) return;
    setPaying(record);
    setTransferRef("");
    setNotes("");
  };

  const submitPay = async (): Promise<void> => {
    if (!paying || !onMarkPaid) return;
    setSaving(true);
    try {
      await onMarkPaid(paying, transferRef.trim(), notes.trim());
      setPaying(null);
    } finally {
      setSaving(false);
    }
  };

  if (items.length === 0) {
    return <p className="text-sm text-subtle text-center py-10">No settlements yet.</p>;
  }

  return (
    <>
      <div className="bg-white rounded-xl border border-card-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted-bg text-subtle text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Date</th>
                <th className="text-left px-4 py-3 font-medium">Paid to</th>
                <th className="text-left px-4 py-3 font-medium">Order</th>
                <th className="text-left px-4 py-3 font-medium">Breakdown</th>
                <th className="text-right px-4 py-3 font-medium">Net</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                {admin && <th className="text-right px-4 py-3 font-medium">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {items.map((row) => {
                const storeRow = row.kind === "store";
                return (
                  <tr key={row.id} className="align-top hover:bg-muted-bg/40">
                    <td className="px-4 py-3 text-subtle whitespace-nowrap">{when(row.created_at)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-heading">
                        {storeRow ? row.store_name || "Store" : row.partner_name || "Rider"}
                      </p>
                      <p className="text-xs text-subtle">
                        {storeRow ? "Store" : "Rider"}
                        {row.partner_name && storeRow ? "" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs text-heading">
                        {row.order_id || row.group_id || row.trip_id || "—"}
                      </p>
                      {row.group_id && row.order_id && (
                        <p className="text-xs text-subtle">Group {row.group_id}</p>
                      )}
                      {row.payment_ref && (
                        <p className="text-xs text-subtle">Ref {row.payment_ref}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-subtle leading-relaxed">
                      {storeRow ? (
                        <>
                          <div>
                            Items {money(row.items_value)} + GST {money(row.gst_amount)}
                          </div>
                          <div>
                            − Commission {money(row.commission)} + GST {money(row.commission_gst)}
                          </div>
                          <div>
                            − Transfer {money(row.transfer_fee)} + GST {money(row.transfer_gst)}
                            {row.refund_amount > 0 && <> · − Refund {money(row.refund_amount)}</>}
                          </div>
                        </>
                      ) : (
                        <>
                          <div>Delivery fee {money(row.delivery_fee)}</div>
                          <div>− Commission {money(row.commission)}</div>
                          <div>− TDS {money(row.tds)}</div>
                          <div>No transfer fee deducted</div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="font-semibold text-heading whitespace-nowrap">
                        {money(row.net_amount)}
                      </p>
                      <p className="text-xs text-subtle">{storeRow ? "to store" : "to rider"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                          row.status === "paid"
                            ? "bg-success/10 text-success"
                            : row.status === "cancelled"
                              ? "bg-danger/10 text-danger"
                              : "bg-warning/10 text-warning"
                        }`}
                      >
                        {row.status}
                      </span>
                      {row.transfer_ref && (
                        <p className="text-xs text-subtle mt-1">UTR {row.transfer_ref}</p>
                      )}
                    </td>
                    {admin && (
                      <td className="px-4 py-3 text-right">
                        {row.status === "pending" && onMarkPaid ? (
                          <button
                            onClick={() => openPay(row)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-coral text-white text-xs font-medium hover:bg-coral-hover"
                          >
                            <CheckCircle2 size={14} /> Mark paid
                          </button>
                        ) : (
                          <span className="text-xs text-subtle">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {paying && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-lg font-semibold text-heading">Mark settlement paid</h3>
            <p className="mt-1 text-sm text-subtle">
              {paying.kind === "store"
                ? paying.store_name || "Store"
                : paying.partner_name || "Rider"}{" "}
              · {money(paying.net_amount)}
            </p>
            <label className="mt-4 block text-xs font-medium text-subtle">
              Transfer reference / UTR
            </label>
            <input
              value={transferRef}
              onChange={(e) => setTransferRef(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-card-border px-3 py-2 text-sm outline-none focus:border-coral"
            />
            <label className="mt-3 block text-xs font-medium text-subtle">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Optional"
              className="mt-1 w-full rounded-lg border border-card-border px-3 py-2 text-sm outline-none focus:border-coral"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setPaying(null)}
                className="px-4 py-2 rounded-lg border border-card-border text-sm text-heading hover:bg-muted-bg"
                disabled={saving}
              >
                Cancel
              </button>
              <button
                onClick={submitPay}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-coral text-white text-sm font-medium hover:bg-coral-hover disabled:opacity-60"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                Confirm paid
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
