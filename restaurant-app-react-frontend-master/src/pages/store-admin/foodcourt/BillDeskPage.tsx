import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Minus, Loader2, Search, Banknote, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { HallLiveOrdersPanel } from "@/components/store-admin/orders/HallLiveOrdersPanel";
import { foodcourtApi, menuApi, tspApi, type FoodCourtCounter } from "@/lib/api";
import type { MenuItem } from "@/types";
import { useHallCart, type HallCartLine } from "./useHallCart";

export default function BillDeskPage() {
  const hallId = localStorage.getItem("store_id") || "";
  const hallName = localStorage.getItem("store_name") || "Food Court";
  const navigate = useNavigate();
  const [counters, setCounters] = useState<FoodCourtCounter[]>([]);
  const [menus, setMenus] = useState<Record<string, MenuItem[]>>({});
  const [query, setQuery] = useState("");
  const { cart, setCart, clear } = useHallCart(hallId);
  const [payMethod, setPayMethod] = useState("cash");
  const [isSplitPayment, setIsSplitPayment] = useState(false);
  const [cashIn, setCashIn] = useState("");
  const [billing, setBilling] = useState(false);
  const [lastToken, setLastToken] = useState<{ token: string; total: number } | null>(null);
  const [loadError, setLoadError] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [hallAutoQr, setHallAutoQr] = useState(false);
  const [deskQr, setDeskQr] = useState<{ url: string; ref: string; token: string; total: number } | null>(null);

  useEffect(() => {
    if (!hallId) return;
    tspApi.config(hallId).then((c) => setHallAutoQr(!!c.auto_qr)).catch(() => {});
  }, [hallId]);


  useEffect(() => {
    if (!hallId) return;
    foodcourtApi.todayBills(hallId)
      .then((bills) => setPendingCount(bills.filter((b) => b.payment_status === "pending").length))
      .catch(() => {});
    const t = setInterval(() => {
      foodcourtApi.todayBills(hallId)
        .then((bills) => setPendingCount(bills.filter((b) => b.payment_status === "pending").length))
        .catch(() => {});
    }, 10000);
    return () => clearInterval(t);
  }, [hallId]);

  useEffect(() => {
    if (!hallId) return;
    foodcourtApi.counters(hallId).then((list) => {
      const live = list.filter((c) => c.approval === "active");
      setCounters(live);
      live.forEach((c) => {
        menuApi.getAdminMenu(c.id, 1, 100)
          .then((r) => setMenus((p) => ({ ...p, [c.id]: r.items ?? [] })))
          .catch((e) => {
            const msg = (e as { response?: { data?: { detail?: string }; status?: number } });
            setLoadError(`Menu failed for ${c.name}: ${msg?.response?.status ?? ""} ${msg?.response?.data?.detail ?? ""}`);
            setMenus((p) => ({ ...p, [c.id]: [] }));
          });
      });
    }).catch(() => toast.error("Failed to load counters"));
  }, [hallId]);

  const allItems = useMemo(
    () => Object.entries(menus).flatMap(([cid, items]) =>
      items.map((item) => ({ c: counters.find((x) => x.id === cid)!, item }))
    ).filter((x) => x.c),
    [menus, counters]
  );

  const q = query.trim().toLowerCase();
  const gridItems = useMemo(() => {
    if (q) {
      return allItems.filter(({ item }) =>
        item.name.toLowerCase().includes(q));
    }
    const pop = allItems.filter(({ item }) => item.image).slice(0, 10);
    const popIds = new Set(pop.map(({ item }) => item._id));
    return [...pop, ...allItems.filter(({ item }) => !popIds.has(item._id))];
  }, [allItems, q]);

  const addLine = (c: FoodCourtCounter, item: MenuItem, mode: "dine_in" | "takeaway"): void => {
    const id = item._id;
    const price = item.price ?? 0;
    setCart((prev) => {
      const found = prev.find((l) => l.itemId === id && l.store === c.id && l.serveMode === mode);
      if (found) {
        return prev.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, {
        store: c.id,
        storeName: c.name,
        itemId: id,
        itemName: item.name,
        price,
        qty: 1,
        serveMode: mode,
      }];
    });
  };

  const setQty = (line: HallCartLine, qty: number): void => {
    setCart((prev) => qty <= 0 ? prev.filter((l) => l !== line) : prev.map((l) => (l === line ? { ...l, qty } : l)));
  };

  const total = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const splitCash = Math.min(total, Math.max(0, parseFloat(cashIn) || 0));

  const pollDeskQr = (ref: string): void => {
    let alive = true;
    const tick = async (): Promise<void> => {
      try {
        const s = await tspApi.status(ref);
        if (!alive) return;
        if (s.state === "COMPLETED") {
          setDeskQr(null);
          toast.success("UPI paid — kitchens fired");
          return;
        }
        if (s.state === "FAILED") {
          setDeskQr(null);
          toast.error("UPI failed — collect manually");
          return;
        }
        setTimeout(() => { if (alive) void tick(); }, 3000);
      } catch {
        setTimeout(() => { if (alive) void tick(); }, 5000);
      }
    };
    void tick();
    setTimeout(() => { alive = false; }, 600000);
  };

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
      // Auto-QR: full-UPI bills get a live QR. Paid ping fires kitchens.
      if (method === "upi" && hallAutoQr) {
        try {
          const pay = await tspApi.pay({ kind: "hall", ref_id: res.id, store_id: hallId });
          const qr = await QRCode.toDataURL(pay.redirect_url, { width: 400, margin: 2 });
          setDeskQr({ url: qr, ref: pay.ref, token: res.token, total: res.total });
          pollDeskQr(pay.ref);
        } catch {
          toast.error("QR failed — collect manually");
        }
      } else {
        toast.success(`Token ${res.token} — Rs. ${res.total}`);
      }
    } catch {
      toast.error("Billing failed");
    } finally {
      setBilling(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-4rem)]">
      <Breadcrumb items={[{ label: hallName }, { label: "Bill Desk" }]} />
      {lastToken && (
        <div className="shrink-0 p-4 rounded-xl bg-green-50 border border-green-200 text-center">
          <p className="text-sm text-subtle">Token</p>
          <p className="text-3xl font-extrabold text-heading">{lastToken.token}</p>
          <p className="text-sm font-semibold text-heading">Rs. {lastToken.total}</p>
        </div>
      )}
      {pendingCount > 0 && (
        <div className="shrink-0 p-3 rounded-xl bg-yellow-50 border border-yellow-200 text-center text-sm font-bold text-yellow-800">
          {pendingCount} unpaid scanner {pendingCount === 1 ? "order" : "orders"} — collect cash in Orders
        </div>
      )}
      <div className="flex flex-col items-start gap-4 lg:min-h-0 lg:flex-1 lg:flex-row lg:overflow-hidden">
        <div className="flex w-full flex-col gap-4 lg:h-full lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      <div className="flex shrink-0 items-center gap-2 px-3 py-2.5 bg-white border border-card-border rounded-xl">
        <Search size={16} className="text-subtle" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search dishes across counters..."
          className="flex-1 text-sm outline-none bg-transparent"
        />
      </div>
      {loadError && <p className="shrink-0 text-xs text-danger">{loadError}</p>}
      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <p className="text-sm font-semibold text-heading mb-2">{q ? `Results for "${query}"` : "Dishes"}</p>
        <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
          {gridItems.length === 0 && <p className="text-sm text-subtle col-span-full">No dishes.</p>}
          {gridItems.map(({ c, item }) => (
            <div key={`${c.id}-${item._id}`} className="bg-white rounded-xl border border-card-border overflow-hidden">
              {item.image
                ? <img src={item.image} alt={item.name} className="w-full h-24 object-cover" />
                : <div className="w-full h-24 bg-muted-bg flex items-center justify-center text-2xl">🍽️</div>}
              <div className="p-2">
                <p className="text-xs font-semibold text-heading truncate">{item.name}</p>
                <p className="text-[11px] text-subtle truncate">{c.name}</p>
                <p className="text-xs font-bold text-heading mt-1">Rs. {item.price}</p>
                <div className="flex gap-1 mt-1.5">
                  <button onClick={() => addLine(c, item, "dine_in")} className="flex-1 py-1 text-[11px] font-bold rounded-lg bg-orange-100 text-orange-700">
                    Dine In
                  </button>
                  <button onClick={() => addLine(c, item, "takeaway")} className="flex-1 py-1 text-[11px] font-bold rounded-lg bg-amber-100 text-amber-700">
                    Takeaway
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
        </div>
        <div className="w-full shrink-0 overflow-y-auto rounded-xl border border-card-border bg-white p-4 lg:h-full lg:w-96">
          <p className="text-sm font-semibold text-heading mb-2">Order summary ({cart.reduce((s, l) => s + l.qty, 0)} items)</p>
          {cart.length === 0 && <p className="text-xs text-subtle">Tap + on dishes, pick Dine-in or Takeaway.</p>}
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
      <HallLiveOrdersPanel hallId={hallId} />
      {deskQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setDeskQr(null)}>
          <div className="bg-white rounded-2xl w-full max-w-xs p-6 space-y-3 text-center" onClick={(e) => e.stopPropagation()}>
            <p className="font-bold text-heading">Scan & Pay Rs. {deskQr.total}</p>
            <p className="text-xs text-subtle">Token {deskQr.token}</p>
            <img src={deskQr.url} alt="Pay QR" className="w-56 h-56 mx-auto rounded-lg border border-card-border" />
            <p className="text-xs text-subtle">Waiting for payment...</p>
            <button onClick={() => setDeskQr(null)} className="w-full py-2.5 rounded-xl border border-card-border text-sm font-bold">
              Close (collect manually)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}