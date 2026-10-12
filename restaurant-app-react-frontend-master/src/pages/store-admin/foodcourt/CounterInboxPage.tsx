import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Eye } from "lucide-react";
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

export default function CounterInboxPage() {
  const storeName = localStorage.getItem("store_name") || "Counter";
  const navigate = useNavigate();
  const [bills, setBills] = useState<FoodCourtBill[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    foodcourtApi.inbox()
      .then(setBills)
      .catch(() => toast.error("Failed to load orders"))
      .finally(() => setLoading(false));
  }, []);

  const me = myId();

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  return (
    <div className="space-y-4">
      <Breadcrumb items={[{ label: storeName }, { label: "Counter Orders" }]} />
      <h1 className="text-2xl font-semibold text-heading">Counter Orders</h1>
      <div className="bg-white rounded-xl border border-card-border overflow-x-auto">
        <table className="w-full text-sm table-fixed">
          <thead>
              <tr className="border-b border-card-border text-left text-xs text-subtle">
                <th className="px-5 py-3.5 w-[8%]">Token</th>
                <th className="px-5 py-3.5 w-[16%]">Date / Time</th>
                <th className="px-5 py-3.5 text-left w-[12%]">Sales</th>
                <th className="px-5 py-3.5 w-[8%]">Type</th>
                <th className="px-5 py-3.5 text-left w-[8%]">%</th>
                <th className="px-5 py-3.5 text-left w-[14%]">Hall gets</th>
                <th className="px-5 py-3.5 text-left w-[14%]">You get</th>
                <th className="px-5 py-3.5 text-left w-[12%]">Status</th>
                <th className="px-5 py-3.5 text-left w-[8%]">Details</th>
              </tr>
          </thead>
          <tbody>
            {bills.map((b) => {
              const myLines = b.lines.filter((l) => l.store === me);
              if (myLines.length === 0) return null;
              const sub = myLines.reduce((s, l) => s + l.price * l.quantity, 0);
              const split = (b.split ?? []).find((r) => r.store === me);
              const done = myLines.every((l) => l.collected);
              return (
                <tr key={b.id} className="border-b border-card-border last:border-0 hover:bg-muted-bg">
                  <td className="px-5 py-3.5 font-extrabold text-heading whitespace-nowrap">{b.token}</td>
                  <td className="px-5 py-3.5 text-subtle whitespace-nowrap">
                    {b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                  </td>
                  <td className="px-5 py-3.5 text-left">Rs. {sub.toFixed(2)}</td>
                  <td className="px-5 py-3.5 capitalize">{b.source || "pos"}</td>
                  <td className="px-5 py-3.5 text-left">{split?.percent ?? 0}%</td>
                  <td className="px-5 py-3.5 text-left text-coral font-semibold">
                    Rs. {split ? split.hall_cut.toFixed(2) : "0"}
                  </td>
                  <td className="px-5 py-3.5 text-left font-bold text-heading">
                    Rs. {split ? split.counter_gets.toFixed(2) : sub.toFixed(2)}
                  </td>
                  <td className="px-5 py-3.5 text-left">
                    {done
                      ? <span className="text-xs font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full">Served</span>
                      : <span className="text-xs font-bold text-yellow-700 bg-yellow-50 px-2 py-0.5 rounded-full">Preparing</span>}
                  </td>
                  <td className="px-5 py-3.5 text-left">
                    <button onClick={() => navigate(`/store-admin/counter-orders/${b.id}`)} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md inline-flex">
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
