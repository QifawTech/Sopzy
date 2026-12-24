import { useEffect, useState } from "react";
import { Loader2, QrCode, Printer, Store as StoreIcon } from "lucide-react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, type FoodCourtPayouts } from "@/lib/api";

export default function HallDashboardPage() {
  const hallId = localStorage.getItem("store_id") || "";
  const hallName = localStorage.getItem("store_name") || "Food Court";
  const courtCode = (() => {
    try {
      const raw = localStorage.getItem("store");
      const parsed = raw ? JSON.parse(raw) : null;
      return String(parsed?.court_code || "");
    } catch {
      return "";
    }
  })();
  const [days, setDays] = useState(7);
  const [data, setData] = useState<FoodCourtPayouts | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrUrl, setQrUrl] = useState("");
  const [showQr, setShowQr] = useState(false);

  const openQr = async (): Promise<void> => {
    const url = `${window.location.origin}/hall/${hallId}`;
    try {
      setQrUrl(await QRCode.toDataURL(url, { width: 400, margin: 2 }));
    } catch {
      setQrUrl("");
    }
    setShowQr(true);
  };

  useEffect(() => {
    setLoading(true);
    foodcourtApi.payouts(hallId, days)
      .then(setData)
      .catch(() => toast.error("Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, [hallId, days]);

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-4">
      <Breadcrumb items={[{ label: hallName }, { label: "Dashboard" }]} />
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold text-heading flex-1">Hall Dashboard</h1>
        {courtCode && (
          <span className="px-3 py-1.5 text-sm font-extrabold rounded-lg bg-coral/10 text-coral tracking-widest">
            {courtCode}
          </span>
        )}
        <button onClick={openQr} className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold rounded-lg border border-card-border hover:bg-muted-bg">
          <QrCode size={15} /> QR
        </button>
        {([1, 7, 30] as const).map((d) => (
          <button key={d} onClick={() => setDays(d)} className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${days === d ? "bg-heading text-white border-heading" : "border-card-border"}`}>
            {d === 1 ? "Today" : `${d}d`}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Bills", value: String(data?.bills ?? 0) },
          { label: "App orders", value: String(data?.app_orders ?? 0) },
          { label: "Total", value: `Rs. ${data?.total ?? 0}` },
          { label: "Hall cut", value: `Rs. ${data?.hall_cut ?? 0}` },
          { label: "To counters", value: `Rs. ${data?.counters_pay ?? 0}` },
        ].map((s) => (
          <div key={s.label} className="p-4 bg-white rounded-xl border border-card-border">
            <p className="text-xs text-subtle">{s.label}</p>
            <p className="text-lg font-extrabold text-heading">{s.value}</p>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-xl border border-card-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-card-border text-left text-xs text-subtle">
              <th className="px-4 py-3">Counter</th>
              <th className="px-4 py-3 text-left">Sales</th>
              <th className="px-4 py-3 text-left">%</th>
              <th className="px-4 py-3 text-left">Hall gets</th>
              <th className="px-4 py-3 text-left">Counter gets</th>
            </tr>
          </thead>
          <tbody>
            {(data?.rows ?? []).map((r) => (
              <tr key={r.store} className="border-b border-card-border last:border-0">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {r.store_logo ? (
                      <img
                        src={r.store_logo}
                        alt={r.store_name}
                        className="w-9 h-9 rounded-lg object-cover border border-card-border shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                        <StoreIcon size={16} className="text-subtle" />
                      </div>
                    )}
                    <span className="font-semibold text-heading">{r.store_name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-left">Rs. {r.subtotal}</td>
                <td className="px-4 py-3 text-left">{r.percent}%</td>
                <td className="px-4 py-3 text-left text-coral font-bold">Rs. {r.hall_cut}</td>
                <td className="px-4 py-3 text-left font-bold text-heading">Rs. {r.counter_gets}</td>
              </tr>
            ))}
            {(data?.rows ?? []).length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-subtle text-sm">No sales yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {showQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowQr(false)}>
          <div className="bg-white rounded-2xl w-full max-w-xs p-6 space-y-3 text-center" onClick={(e) => e.stopPropagation()}>
            <p className="font-bold text-heading">Scan to order</p>
            <p className="text-xs text-subtle break-all">{`${window.location.origin}/hall/${hallId}`}</p>
            {qrUrl
              ? <img src={qrUrl} alt="Hall QR" className="w-56 h-56 mx-auto rounded-lg border border-card-border" />
              : <p className="text-xs text-subtle">QR failed — use the link above.</p>}
            <button onClick={() => window.print()} className="w-full py-2.5 rounded-xl border border-card-border text-sm font-bold flex items-center justify-center gap-2">
              <Printer size={15} /> Print
            </button>
            <button onClick={() => setShowQr(false)} className="w-full py-2.5 rounded-xl bg-coral text-white text-sm font-bold">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
