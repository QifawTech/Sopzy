import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Plus, Minus, Loader2, ArrowLeft, Banknote, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { foodcourtApi, menuApi, type FoodCourtCounter } from "@/lib/api";
import type { MenuItem } from "@/types";
import { useHallCart } from "./useHallCart";

export default function CounterMenuPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const hallId = localStorage.getItem("store_id") || "";
  const hallName = localStorage.getItem("store_name") || "Food Court";
  const [counter, setCounter] = useState<FoodCourtCounter | null>(null);
  const [dishes, setDishes] = useState<MenuItem[]>([]);
  const { cart, setCart, clear } = useHallCart(hallId);
  const [payMethod, setPayMethod] = useState("cash");
  const [isSplitPayment, setIsSplitPayment] = useState(false);
  const [cashIn, setCashIn] = useState("");
  const [billing, setBilling] = useState(false);
  const [lastToken, setLastToken] = useState<{ token: string; total: number } | null>(null);

  useEffect(() => {
    if (!hallId || !id) return;
    foodcourtApi.counters(hallId).then((list) => {
      const found = list.find((c) => c.id === id) ?? null;
      setCounter(found);
      if (found) {
        menuApi.getAdminMenu(found.id, 1, 100)
          .then((r) => setDishes(r.items ?? []))
          .catch(() => toast.error("Failed to load dishes"));
      }
    }).catch(() => toast.error("Failed to load counter"));
  }, [hallId, id]);

  const addLine = (item: MenuItem, mode: "dine_in" | "takeaway"): void => {
    if (!counter) return;
    const price = item.price ?? 0;
    setCart((prev) => {
      const found = prev.find((l) => l.itemId === item._id && l.store === counter.id && l.serveMode === mode);
      if (found) return prev.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, {
        store: counter.id,
        storeName: counter.name,
        itemId: item._id,
        itemName: item.name,
        price,
        qty: 1,
        serveMode: mode,
      }];
    });
  };

  const setQty = (line: (typeof cart)[number], qty: number): void => {
    setCart((prev) => qty <= 0 ? prev.filter((l) => l !== line) : prev.map((l) => (l === line ? { ...l, qty } : l)));
  };

  const total = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const splitCash = Math.min(total, Math.max(0, parseFloat(cashIn) || 0));

  const placeBill = async (): Promise<void> => {
    if (cart.length === 0) {
      toast.error("Cart is empty");
      return;
    }
    const method = isSplitPayment ? "split" : payMethod;
    if (method === "cash") {
      const amt = parseFloat(cashIn);
      if (isNaN(amt) || amt < total) {
        toast.error("Enter collected cash (covers total)");
        return;
      }
    }
    setBilling(true);
    try {
      const res = await foodcourtApi.createBill(hallId, {
        lines: cart.map((l) => ({
          store: l.store,
          store_name: l.storeName,
          item_id: l.itemId,
          item_name: l.itemName,
          price: l.price,
          quantity: l.qty,
          serve_mode: l.serveMode,
          collected: false,
        })),
        payment_method: method,
        ...(method === "split" ? { cash_amount: splitCash } : {}),
      });
      setLastToken({ token: res.token, total: res.total });
      clear();
      toast.success(`Token ${res.token} — Rs. ${res.total}`);
    } catch {
      toast.error("Billing failed");
    } finally {
      setBilling(false);
    }
  };

  return (
    <div className="space-y-4">
      <Breadcrumb items={[{ label: hallName }, { label: "Counters" }, { label: counter?.name ?? "..." }]} />
      <button onClick={() => navigate("/store-admin/hall/desk")} className="flex items-center gap-1 text-sm text-subtle hover:text-heading">
        <ArrowLeft size={14} /> All counters
      </button>
      {lastToken && (
        <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-center">
          <p className="text-sm text-subtle">Token</p>
          <p className="text-3xl font-extrabold text-heading">{lastToken.token}</p>
          <p className="text-sm font-semibold text-heading">Rs. {lastToken.total}</p>
        </div>
      )}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <div className="flex-1 min-w-0 w-full">
          <p className="text-sm font-semibold text-heading mb-2">{counter?.name} — dishes</p>
          <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
            {dishes.length === 0 && <p className="text-sm text-subtle col-span-full">No dishes.</p>}
            {dishes.map((item) => (
              <div
                key={item._id}
                className="bg-white rounded-lg border border-card-border p-3"
              >
                {item.image
                  ? <img src={item.image} alt={item.name} className="w-full h-28 rounded-md object-cover mb-2" />
                  : <div className="w-full h-28 rounded-md bg-muted-bg mb-2" />}
                <p className="text-sm font-medium text-heading truncate">{item.name}</p>
                <p className="text-sm font-semibold text-heading mt-2">Rs. {item.price}</p>
                <div className="flex gap-1 mt-1.5">
                  <button onClick={() => addLine(item, "dine_in")} className="flex-1 py-1 text-[11px] font-bold rounded-lg bg-orange-100 text-orange-700">
                    Dine In
                  </button>
                  <button onClick={() => addLine(item, "takeaway")} className="flex-1 py-1 text-[11px] font-bold rounded-lg bg-amber-100 text-amber-700">
                    Takeaway
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="w-full lg:w-96 shrink-0 p-4 bg-white rounded-xl border border-card-border h-fit sticky top-4">
          <p className="text-sm font-semibold text-heading mb-2">Order summary ({cart.reduce((s, l) => s + l.qty, 0)} items)</p>
          {cart.length === 0 && <p className="text-xs text-subtle">Tap a dish, pick Dine-in or Takeaway.</p>}
          {cart.map((l, idx) => (
            <div key={`${l.store}-${l.itemId}-${l.serveMode}-${idx}`} className="py-2 border-b border-card-border last:border-0">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold text-heading flex-1">{l.itemName} <span className="text-subtle font-normal">· {l.storeName}</span></p>
                <button onClick={() => setQty(l, l.qty - 1)} className="p-1 border border-card-border rounded"><Minus size={12} /></button>
                <span className="text-xs font-bold w-4 text-center">{l.qty}</span>
                <button onClick={() => setQty(l, l.qty + 1)} className="p-1 border border-card-border rounded"><Plus size={12} /></button>
              </div>
              <div className="flex items-center mt-1">
                <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${l.serveMode === "dine_in" ? "bg-orange-100 text-orange-700" : "bg-amber-100 text-amber-700"}`}>
                  {l.serveMode === "dine_in" ? "Dine-in" : "Takeaway"}
                </span>
                <span className="ml-auto text-xs font-bold text-heading">Rs. {l.price * l.qty}</span>
              </div>
            </div>
          ))}
          {cart.length > 0 && (
            <>
              <div className="space-y-2 mt-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-heading">Choose Payment</span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-xs text-subtle">Split</span>
                    <div
                      onClick={() => {
                        const next = !isSplitPayment;
                        setIsSplitPayment(next);
                        setPayMethod(next ? "split" : "cash");
                      }}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${isSplitPayment ? "bg-coral" : "bg-gray-300"}`}
                    >
                      <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform ${isSplitPayment ? "translate-x-4" : "translate-x-0.5"}`} />
                    </div>
                  </label>
                </div>
                {!isSplitPayment && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setPayMethod("cash")}
                      className={`flex items-center justify-center gap-2 px-3 py-3 rounded-lg font-medium transition-colors ${payMethod === "cash" ? "bg-coral text-white" : "bg-coral/10 text-coral border border-coral/30 hover:bg-coral/20"}`}
                    >
                      <Banknote size={16} /> Cash
                    </button>
                    <button
                      onClick={() => setPayMethod("upi")}
                      className={`flex items-center justify-center gap-2 px-3 py-3 rounded-lg font-medium transition-colors ${payMethod === "upi" ? "bg-blue-600 text-white" : "bg-blue-100 text-blue-700 border border-blue-300 hover:bg-blue-200"}`}
                    >
                      <Smartphone size={16} /> UPI QR
                    </button>
                  </div>
                )}
              </div>
              {payMethod === "cash" && !isSplitPayment && (
                <div className="space-y-2 mt-2">
                  <label className="block text-sm font-medium text-heading">Amount Collected</label>
                  <input
                    type="number"
                    value={cashIn}
                    onChange={(e) => setCashIn(e.target.value)}
                    placeholder="Enter amount"
                    className="w-full px-3 py-2 text-lg border border-card-border rounded-lg"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    {[100, 200, 500, 1000].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCashIn(String(val))}
                        className="px-2 py-1.5 border border-card-border rounded-lg text-xs font-medium text-heading hover:bg-muted-bg"
                      >
                        Rs. {val}
                      </button>
                    ))}
                  </div>
                  {(() => {
                    const amt = parseFloat(cashIn);
                    if (!isNaN(amt) && amt >= total) {
                      return (
                        <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                          <p className="text-sm text-green-700">Balance to return: <strong>Rs. {(amt - total).toFixed(2)}</strong></p>
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}
              {payMethod === "upi" && !isSplitPayment && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg mt-2">
                  <p className="text-sm text-blue-700">Collect <strong>Rs. {total}</strong> via UPI QR</p>
                </div>
              )}
              {isSplitPayment && (
                <div className="space-y-2 mt-2">
                  <label className="block text-sm font-medium text-heading">Cash Amount</label>
                  <input
                    type="number"
                    value={cashIn}
                    onChange={(e) => setCashIn(e.target.value)}
                    placeholder="Enter cash amount"
                    className="w-full px-3 py-2 text-lg border border-card-border rounded-lg"
                  />
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm text-blue-700">UPI collects <strong>Rs. {(total - splitCash).toFixed(2)}</strong></p>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between mt-3">
                <p className="font-bold text-heading">Rs. {total}</p>
                <button onClick={placeBill} disabled={billing} className="px-5 py-2.5 bg-coral text-white text-sm font-bold rounded-lg disabled:opacity-50">
                  {billing ? <Loader2 size={16} className="animate-spin" /> : "Bill + Token"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
