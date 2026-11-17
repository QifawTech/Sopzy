import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Eye } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, type FoodCourtBill } from "@/lib/api";

export default function TokensPage() {
  const hallName = localStorage.getItem("store_name") || "Food Court";
  const hallId = localStorage.getItem("store_id") || "";
  const navigate = useNavigate();
  const [bills, setBills] = useState<FoodCourtBill[]>([]);
  const [loading, setLoading] = useState(true);

  const load = (): void => {
    foodcourtApi.todayBills(hallId)
      .then(setBills)
      .catch(() => toast.error("Failed to load orders"))
      .finally(() => setLoading(false));
  };

  useEffect(load, [hallId]);

  const markPaid = async (id: string): Promise<void> => {
    try {
      await foodcourtApi.markPaid(id);
      toast.success("Paid — kitchens fired");
      load();
    } catch {
      toast.error("Failed");
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }

  const paid = bills.filter((b) => b.payment_status !== "pending");
  const pending = bills.filter((b) => b.payment_status === "pending");

  return (
    <div className="space-y-4">
      <Breadcrumb items={[{ label: hallName }, { label: "Orders" }]} />
      <h1 className="text-2xl font-semibold text-heading">Orders ({paid.length})</h1>

      {pending.length > 0 && (
        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-xl space-y-2">
          <p className="text-sm font-bold text-heading">Waiting payment ({pending.length})</p>
          {pending.map((b) => (
            <div key={b.id} className="flex items-center gap-2 text-sm">
              <span className="font-extrabold text-heading">{b.token}</span>
              <span className="text-subtle">Rs. {b.total} · {b.payment_method}</span>
              <button onClick={() => markPaid(b.id)} className="ml-auto px-3 py-1.5 text-xs font-bold rounded-lg bg-coral text-white">
                Mark Paid
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="bg-white rounded-xl border border-card-border overflow-x-auto">
        <table className="w-full text-sm table-fixed">
          <thead>
            <tr className="border-b border-card-border text-left text-xs text-subtle">
              <th className="px-5 py-3.5 w-[10%]">Token</th>
              <th className="px-5 py-3.5 w-[18%]">Date / Time</th>
              <th className="px-5 py-3.5 text-left w-[12%]">Total</th>
              <th className="px-5 py-3.5 w-[12%]">Payment</th>
              <th className="px-5 py-3.5 w-[10%]">Type</th>
              <th className="px-5 py-3.5 text-left w-[14%]">Hall cut</th>
              <th className="px-5 py-3.5 text-left w-[14%]">Status</th>
              <th className="px-5 py-3.5 text-left w-[10%]">Details</th>
            </tr>
          </thead>
          <tbody>
            {paid.map((b) => {
              const hallCut = b.split.reduce((s, r) => s + r.hall_cut, 0);
              return (
                <tr key={b.id} className="border-b border-card-border last:border-0 hover:bg-muted-bg">
                  <td className="px-5 py-3.5 font-extrabold text-heading whitespace-nowrap">{b.token}</td>
                  <td className="px-5 py-3.5 text-subtle whitespace-nowrap">
                    {b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                  </td>
                  <td className="px-5 py-3.5 text-left font-bold text-heading">Rs. {b.total}</td>
                  <td className="px-5 py-3.5 capitalize">{b.payment_method}</td>
                  <td className="px-5 py-3.5 capitalize">{b.source || "pos"}</td>
                  <td className="px-5 py-3.5 text-left text-coral font-semibold">Rs. {hallCut.toFixed(2)}</td>
                  <td className="px-5 py-3.5 text-left">
                    {b.payment_status === "pending" ? (
                      <button onClick={() => markPaid(b.id)} className="px-3 py-1.5 text-xs font-bold rounded-lg bg-coral text-white">
                        Mark Paid
                      </button>
                    ) : b.done ? (
                      <span className="text-xs font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full">Served</span>
                    ) : (
                      <span className="text-xs font-bold text-yellow-700 bg-yellow-50 px-2 py-0.5 rounded-full">Preparing</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-left">
                    <button onClick={() => navigate(`/store-admin/hall/orders/${b.id}`)} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md inline-flex">
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {paid.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-subtle text-sm">No orders yet today.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
