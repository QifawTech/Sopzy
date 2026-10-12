import { useCallback, useEffect, useState } from "react";
import { Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, type FoodCourtBill } from "@/lib/api";

function myId(): string {
  try {
    const raw = localStorage.getItem("store");
    const parsed = raw ? JSON.parse(raw) : null;
    return String(parsed?._id || parsed?.id || "");
  } catch {
    return "";
  }
}

export default function CounterKitchenPage() {
  const storeName = localStorage.getItem("store_name") || "Counter";
  const [bills, setBills] = useState<FoodCourtBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState("");

  const load = useCallback((): void => {
    foodcourtApi.inbox()
      .then(setBills)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const collect = async (id: string): Promise<void> => {
    setCollecting(id);
    try {
      await foodcourtApi.collect(id);
      toast.success("Handed over");
      load();
    } catch {
      toast.error("Failed");
    } finally {
      setCollecting("");
    }
  };

  const me = myId();
  const live = bills.filter((b) =>
    b.lines.some((l) => l.store === me && !l.collected)
  );

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-4">
      <Breadcrumb items={[{ label: storeName }, { label: "Live Tokens" }]} />
      <h1 className="text-2xl font-semibold text-heading">
        Live Tokens {live.length > 0 && <span className="text-coral">({live.length})</span>}
      </h1>
      {live.length === 0 && (
        <p className="text-sm text-subtle text-center py-10">All clear. New tokens pop up here.</p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {live.map((b) => (
          <div key={b.id} className="p-5 bg-white rounded-2xl border-2 border-coral/40">
            <p className="text-3xl font-extrabold text-heading">{b.token}</p>
            <div className="mt-3 space-y-2">
              {b.lines.filter((l) => l.store === me && !l.collected).map((l, i) => (
                <div key={i} className="flex items-center gap-2 text-base">
                  <span className="font-bold text-heading">{l.quantity}x</span>
                  <span className="text-heading font-medium flex-1">{l.item_name}</span>
                  <span className={`px-2 py-0.5 rounded text-xs font-bold ${l.serve_mode === "dine_in" ? "bg-orange-100 text-orange-700" : "bg-amber-100 text-amber-700"}`}>
                    {l.serve_mode === "dine_in" ? "DINE-IN" : "TAKEAWAY"}
                  </span>
                </div>
              ))}
            </div>
            <button
              onClick={() => collect(b.id)}
              disabled={collecting === b.id}
              className="mt-4 w-full py-3 bg-coral text-white font-bold rounded-xl disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {collecting === b.id ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
              Handover
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
