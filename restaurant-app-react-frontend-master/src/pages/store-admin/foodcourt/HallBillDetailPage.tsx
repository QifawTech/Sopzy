import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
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

function isHall(): boolean {
  try {
    const raw = localStorage.getItem("store");
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.type === "food_court";
  } catch {
    return false;
  }
}

export default function HallBillDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [bill, setBill] = useState<(FoodCourtBill & { hall_name?: string }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);
  const hall = isHall();
  const me = myId();

  const load = (): void => {
    if (!id) return;
    foodcourtApi.getBill(id)
      .then(setBill)
      .catch(() => toast.error("Failed to load order"))
      .finally(() => setLoading(false));
  };

  useEffect(load, [id]);

  const collect = async (): Promise<void> => {
    if (!id) return;
    setCollecting(true);
    try {
      await foodcourtApi.collect(id);
      toast.success("Handed over");
      load();
    } catch {
      toast.error("Failed");
    } finally {
      setCollecting(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }
  if (!bill) {
    return <p className="text-sm text-subtle text-center py-10">Order not found.</p>;
  }

  const myLines = hall ? bill.lines : bill.lines.filter((l) => l.store === me);
  const mineDone = myLines.length > 0 && myLines.every((l) => l.collected);

  return (
    <div className="space-y-4">
      <Breadcrumb items={[
        { label: bill.hall_name || "Hall" },
        { label: "Orders" },
        { label: bill.token },
      ]} />
      <div className="p-5 bg-white rounded-2xl border border-card-border">
        <div className="flex items-center gap-2">
          <p className="text-3xl font-extrabold text-heading">{bill.token}</p>
          {bill.done && <span className="text-xs font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full">Served</span>}
          <span className="ml-auto text-lg font-bold text-heading">Rs. {bill.total}</span>
        </div>
        <p className="text-xs text-subtle mt-1">
          {bill.created_at ? new Date(bill.created_at).toLocaleString("en-IN") : ""} · <span className="capitalize">{bill.payment_method}</span>
          {bill.payment_method === "split" && bill.cash_amount != null && (
            <span> (Cash Rs. {bill.cash_amount}, UPI Rs. {bill.upi_amount ?? 0})</span>
          )}
          {bill.payment_method === "cash" && bill.cash_amount != null && (
            <span> (Cash Rs. {bill.cash_amount})</span>
          )}
          {bill.payment_method === "upi" && bill.upi_amount != null && (
            <span> (UPI Rs. {bill.upi_amount})</span>
          )}
        </p>
        <div className="mt-4 space-y-2">
          {myLines.map((l, i) => (
            <div key={i} className="flex items-center gap-2 text-sm py-2 border-b border-card-border last:border-0">
              {l.collected
                ? <Check size={15} className="text-green-600" />
                : <span className="w-3.5 h-3.5 rounded-full border border-card-border inline-block" />}
              <span className="text-heading font-medium flex-1">{l.item_name} x{l.quantity}</span>
              {hall && <span className="text-subtle text-xs">{l.store_name}</span>}
              <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${l.serve_mode === "dine_in" ? "bg-orange-100 text-orange-700" : "bg-amber-100 text-amber-700"}`}>
                {l.serve_mode === "dine_in" ? "Dine-in" : "Takeaway"}
              </span>
              <span className="font-bold text-heading">Rs. {l.price * l.quantity}</span>
            </div>
          ))}
        </div>
        {hall && (
          <div className="mt-4 space-y-1">
            {bill.split.map((row) => (
              <div key={row.store} className="text-xs rounded-lg bg-muted-bg p-2 flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-heading">{row.store_name}</span>
                <span className="text-subtle">Rs. {row.subtotal}</span>
                <span className="text-subtle">{row.percent}%</span>
                <span className="text-subtle">Hall Rs. {row.hall_cut}</span>
                <span className="font-bold text-heading ml-auto">Gets Rs. {row.counter_gets}</span>
              </div>
            ))}
          </div>
        )}
        {!hall && !mineDone && myLines.length > 0 && (
          <button onClick={collect} disabled={collecting} className="mt-4 w-full py-3 bg-coral text-white font-bold rounded-xl disabled:opacity-50">
            {collecting ? "Saving..." : "Handover"}
          </button>
        )}
      </div>
    </div>
  );
}
