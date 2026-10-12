import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { DineInTab } from "@/types";

function beep(): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // silent phone: headline still updates
  }
  try {
    navigator.vibrate?.(200);
  } catch {
    // vibration off: ignore
  }
}

function phaseOf(status: string): string {
  if (status === "rejected") return "Rejected";
  if (status === "delivered") return "Served";
  if (status === "ready") return "Ready";
  if (status === "preparing") return "Accepted and Preparing";
  if (status === "confirmed") return "Accepted";
  return "Sent to kitchen";
}

function pillOf(status: string): string {
  if (status === "rejected") return "bg-red-50 text-red-700";
  if (status === "delivered") return "bg-emerald-50 text-emerald-700";
  if (status === "ready") return "bg-green-50 text-green-700";
  if (status === "preparing") return "bg-purple-50 text-purple-700";
  if (status === "confirmed") return "bg-blue-50 text-blue-700";
  return "bg-yellow-50 text-yellow-700";
}

// Stayed page after a table order. Polls the tab, shows every status,
// then asks Order more? Yes = menu, No = Cash / UPI pay.
export function DineInTrackingView({ tab, isOrdering }: { tab: DineInTab; isOrdering: boolean }) {
  const [showPay, setShowPay] = useState(false);
  const prevHeadline = useRef("");

  useEffect(() => {
    void tab.refresh();
    const t = setInterval(() => {
      void tab.refresh(true);
    }, 3000);
    return () => clearInterval(t);
  }, [tab]);

  const terminal = (s: string): boolean => s === "delivered" || s === "rejected";
  const active = tab.orders.filter((o) => !terminal(o.status));
  const allDone = tab.orders.length > 0 && active.length === 0;
  const rejectedCount = tab.orders.filter((o) => o.status === "rejected").length;
  const rejectedLines = tab.orders.reduce(
    (n, o) => n + o.items.filter((i) => i.status === "rejected").length, 0
  );
  const eta = active.reduce<number | null>((m, o) => {
    if (o.prep_minutes == null) return m;
    return m == null ? o.prep_minutes : Math.max(m, o.prep_minutes);
  }, null);

  const headline = tab.orders.length === 0
    ? "No open bill on this table"
    : !allDone
      ? active.some((o) => o.status === "ready")
        ? "Ready — coming now"
        : active.some((o) => o.status === "preparing")
          ? "Preparing"
          : active.some((o) => o.status === "confirmed")
            ? `Accepted${eta != null ? ` · ~${eta} min` : ""}`
            : "Sent to kitchen"
      : tab.total > 0
        ? "Served — enjoy your meal"
        : "All rejected — order again";

  useEffect(() => {
    if (prevHeadline.current && prevHeadline.current !== headline) beep();
    prevHeadline.current = headline;
  }, [headline]);

  return (
    <div className="p-4 pb-56 max-w-2xl mx-auto">
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-card-border dark:border-gray-700 p-4 text-center">
        <p className="text-sm text-subtle dark:text-gray-400">Table {tab.tableNumber}</p>
        <p className="text-xl font-extrabold text-heading dark:text-white mt-1">{headline}</p>
        <p className="text-sm font-bold text-heading dark:text-white mt-1">{formatCurrency(tab.total)}</p>
        {rejectedLines > 0 && (
          <p className="text-xs text-subtle dark:text-gray-400 mt-1">{rejectedLines} rejected — removed from bill</p>
        )}
        {tab.loading && tab.orders.length === 0 && <Loader2 size={16} className="animate-spin mx-auto mt-2 text-subtle" />}
      </div>

      <div className="mt-3 space-y-2">
        {tab.orders.map((o) => {
          const maxBatch = Math.max(
            ...o.items.filter((i) => i.status !== "rejected").map((i) => i.batch ?? 1), 1
          );
          return (
          <div key={o.order_id} className="bg-white dark:bg-gray-900 rounded-xl border border-card-border dark:border-gray-700 p-3">
            <p className="text-sm font-semibold text-heading dark:text-white">{o.order_id}</p>
            {(() => {
              // Served is status truth, not batch math. Delivered = all active served.
              const activeOnes = o.items.filter((i) => i.status !== "rejected");
              const live = o.status === "delivered" ? [] : activeOnes.filter((i) => (i.batch ?? 1) >= maxBatch);
              const served = o.status === "delivered" ? activeOnes : activeOnes.filter((i) => (i.batch ?? 1) < maxBatch);
              const rejected = o.items.filter((i) => i.status === "rejected");
              const eta = (o.status === "confirmed" || o.status === "preparing") && o.prep_minutes != null
                ? ` · ~${o.prep_minutes} min` : "";
              const line = (i: { item_name: string; quantity: number; variant?: string | null; addons?: { name: string }[] }, strike?: boolean) => (
                <span>
                  <p className={`text-sm ${strike ? "line-through text-subtle" : "font-semibold text-heading dark:text-white"}`}>
                    {i.item_name} <span className="font-bold">x{i.quantity}</span>
                  </p>
                  {(i.variant || (i.addons ?? []).length > 0) && (
                    <p className="text-xs text-subtle dark:text-gray-400">
                      {[i.variant, (i.addons ?? []).map((a) => a.name).join(", ")].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </span>
              );
              return (
                <div className="mt-2 space-y-2.5">
                  {live.length > 0 && (
                    <div>
                      <span className={`inline-block px-2.5 py-1 text-xs font-medium rounded-full ${pillOf(o.status)}`}>
                        {phaseOf(o.status)}{eta}
                      </span>
                      <div className="mt-1 space-y-1">
                        {live.map((i, idx) => <span key={idx} className="block">{line(i)}</span>)}
                      </div>
                    </div>
                  )}
                  {served.length > 0 && (
                    <div>
                      <span className="inline-block px-2.5 py-1 text-xs font-medium rounded-full bg-green-50 text-green-700">
                        Served ({served.length})
                      </span>
                      <div className="mt-1 space-y-1">
                        {served.map((i, idx) => <span key={idx} className="block">{line(i)}</span>)}
                      </div>
                    </div>
                  )}
                  {rejected.length > 0 && (
                    <div>
                      <span className="inline-block px-2.5 py-1 text-xs font-medium rounded-full bg-red-50 text-red-700">
                        Rejected ({rejected.length})
                      </span>
                      <div className="mt-1 space-y-1">
                        {rejected.map((i, idx) => <span key={idx} className="block">{line(i, true)}</span>)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
          );
        })}
        {tab.orders.length === 0 && !tab.loading && (
          <p className="text-center text-sm text-subtle dark:text-gray-400 py-6">No open bill on this table.</p>
        )}
      </div>

      {allDone && !showPay && (
        <div className="mt-3 bg-white dark:bg-gray-900 rounded-xl border border-card-border dark:border-gray-700 p-4 text-center">
          <p className="text-base font-bold text-heading dark:text-white">Want to order more?</p>
          {rejectedCount > 0 && tab.total > 0 && (
            <p className="text-xs text-subtle dark:text-gray-400 mt-1">{rejectedCount} rejected — removed from bill</p>
          )}
          {tab.total > 0 ? (
          <div className="flex gap-2 mt-3">
            <button
              onClick={() => tab.setTracking(false)}
              className="flex-1 py-2.5 rounded-xl border border-card-border dark:border-gray-600 text-sm font-bold text-heading dark:text-white"
            >
              Yes, menu
            </button>
            <button
              onClick={() => setShowPay(true)}
              className="flex-1 py-2.5 rounded-xl bg-coral text-white text-sm font-bold"
            >
              No, pay
            </button>
          </div>
          ) : (
          <button
            onClick={() => tab.setTracking(false)}
            className="w-full mt-3 py-2.5 rounded-xl bg-coral text-white text-sm font-bold"
          >
            Yes, order again
          </button>
          )}
        </div>
      )}

      {showPay && tab.total > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-card-border dark:border-gray-700 p-4">
          <div className="max-w-2xl mx-auto">
            <div className="flex gap-2">
              <button
                onClick={() => void tab.payNow()}
                disabled={isOrdering}
                className="flex-1 py-3 rounded-xl bg-coral text-white text-sm font-bold disabled:opacity-50"
              >
                {isOrdering ? "Working..." : `Pay Now ${formatCurrency(tab.total)} (UPI)`}
              </button>
              <button
                onClick={() => void tab.payCounter()}
                disabled={isOrdering}
                className="flex-1 py-3 rounded-xl border border-card-border dark:border-gray-600 text-sm font-bold text-heading dark:text-white disabled:opacity-50"
              >
                Cash at counter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
