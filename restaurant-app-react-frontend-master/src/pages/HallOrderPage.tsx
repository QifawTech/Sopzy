import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Plus, Minus, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { foodcourtApi, menuApi } from "@/lib/api";
import type { MenuItem } from "@/types";
import { BrandLogo } from "@/components/shared/BrandLogo";

interface CartLine {
  store: string;
  storeName: string;
  itemId: string;
  itemName: string;
  price: number;
  qty: number;
  serveMode: "dine_in" | "takeaway";
}

// Public QR page. No login. Cash at desk only.
export default function HallOrderPage() {
  const { hall_id } = useParams<{ hall_id: string }>();
  const [hallName, setHallName] = useState("Food Court");
  const [counters, setCounters] = useState<{ id: string; name: string; logo: string | null }[]>([]);
  const [menus, setMenus] = useState<Record<string, MenuItem[]>>({});
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  const [token, setToken] = useState<{ token: string; total: number } | null>(null);

  useEffect(() => {
    if (!hall_id) return;
    foodcourtApi.publicHalls()
      .then((halls) => {
        const hall = halls.find((h) => h.id === hall_id);
        if (!hall) {
          toast.error("Food court not found");
          return;
        }
        setHallName(hall.name);
        setCounters(hall.counters);
        hall.counters.forEach((c) => {
          menuApi.getCustomerMenu(c.id)
            .then((items) => setMenus((p) => ({ ...p, [c.id]: items ?? [] })))
            .catch(() => setMenus((p) => ({ ...p, [c.id]: [] })));
        });
      })
      .catch(() => toast.error("Failed to load hall"));
  }, [hall_id]);

  const q = query.trim().toLowerCase();
  const all = counters.flatMap((c) =>
    (menus[c.id] ?? []).map((item) => ({ c, item }))
  );
  const pop = all.filter(({ item }) => item.image).slice(0, 10);
  const popIds = new Set(pop.map(({ item }) => item._id));
  const grid = q
    ? all.filter(({ item }) => item.name.toLowerCase().includes(q))
    : [...pop, ...all.filter(({ item }) => !popIds.has(item._id))];

  const addLine = (c: { id: string; name: string }, item: MenuItem, mode: "dine_in" | "takeaway"): void => {
    setCart((prev) => {
      const found = prev.find((l) => l.itemId === item._id && l.store === c.id && l.serveMode === mode);
      if (found) return prev.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, {
        store: c.id, storeName: c.name, itemId: item._id,
        itemName: item.name, price: item.price ?? 0, qty: 1, serveMode: mode,
      }];
    });
  };

  const total = cart.reduce((s, l) => s + l.price * l.qty, 0);

  const place = async (): Promise<void> => {
    if (cart.length === 0) {
      toast.error("Cart is empty");
      return;
    }
    if (placingRef.current) return;
    placingRef.current = true;
    setPlacing(true);
    const cartKey = JSON.stringify(
      cart.map((l) => [l.store, l.itemId, l.qty, l.serveMode, l.price])
    );
    try {
      // UPI only. No bill yet. Checkout first, bill born on success.
      const who = [name.trim(), phone.trim()].filter(Boolean).join(", ");
      const co = await foodcourtApi.guestCheckout(hall_id!, {
        lines: cart.map((l) => ({
          store: l.store,
          store_name: l.storeName,
          item_id: l.itemId,
          item_name: who ? `${l.itemName} (${who})` : l.itemName,
          price: l.price,
          quantity: l.qty,
          serve_mode: l.serveMode,
          collected: false,
        })),
          payment_method: "upi",
          cart_key: cartKey,
        });
      setCart([]);
      window.location.href = co.redirect_url;
      return;
    } catch {
      toast.error("Order failed");
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  };

  if (token) {
    return (
      <div className="min-h-screen bg-muted-bg flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-sm w-full text-center space-y-2">
          <BrandLogo height={40} />
          <p className="text-sm text-subtle">Pay cash at desk, then collect</p>
          <p className="text-6xl font-extrabold text-heading">{token.token}</p>
          <p className="text-lg font-bold text-heading">Rs. {token.total}</p>
          <button onClick={() => setToken(null)} className="mt-2 px-5 py-2.5 bg-coral text-white text-sm font-bold rounded-lg">
            Order More
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted-bg pb-80">
      <div className="bg-white border-b border-card-border p-4 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <BrandLogo height={32} />
          <p className="font-bold text-heading flex-1">{hallName}</p>
        </div>
        <div className="max-w-2xl mx-auto mt-3 flex items-center gap-2 px-3 py-2.5 bg-muted-bg rounded-xl">
          <Search size={16} className="text-subtle" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dishes..."
            className="flex-1 text-sm outline-none bg-transparent"
          />
        </div>
      </div>
      <div className="max-w-2xl mx-auto p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {grid.length === 0 && <p className="text-sm text-subtle col-span-full text-center py-8">No dishes.</p>}
        {grid.map(({ c, item }) => (
          <div key={`${c.id}-${item._id}`} className="bg-white rounded-lg border border-card-border p-3">
            {item.image
              ? <img src={item.image} alt={item.name} className="w-full h-28 rounded-md object-cover mb-2" />
              : <div className="w-full h-28 rounded-md bg-muted-bg mb-2" />}
            <p className="text-sm font-medium text-heading truncate">{item.name}</p>
            <p className="text-xs text-subtle truncate">{c.name}</p>
            <p className="text-sm font-semibold text-heading mt-2">Rs. {item.price}</p>
            <div className="flex gap-1 mt-1.5">
              <button onClick={() => addLine(c, item, "dine_in")} className="flex-1 py-1 text-[11px] font-bold rounded-lg bg-orange-100 text-orange-700">
                Dine In
              </button>
              <button onClick={() => addLine(c, item, "takeaway")} className="flex-1 py-1 text-[11px] font-bold rounded-lg bg-amber-100 text-amber-700">
                Takeaway
              </button>
            </div>
          </div>
        ))}
      </div>
      {cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-card-border p-4">
          <div className="max-w-2xl mx-auto">
            <div className="flex gap-2 mb-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name (optional)" className="flex-1 px-3 py-2 text-sm border border-card-border rounded-lg" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (optional)" inputMode="tel" className="flex-1 px-3 py-2 text-sm border border-card-border rounded-lg" />
            </div>
            <div className="max-h-28 overflow-y-auto">
            {cart.map((l, idx) => (
              <div key={`${l.store}-${l.itemId}-${l.serveMode}-${idx}`} className="flex items-center gap-2 text-xs py-1">
                <p className="font-semibold text-heading flex-1">{l.itemName} x{l.qty} <span className="text-subtle">· {l.storeName}</span></p>
                <span className="font-bold">Rs. {l.price * l.qty}</span>
                <button onClick={() => setCart((p) => p.filter((x) => x !== l))} className="text-danger text-xs">Remove</button>
              </div>
            ))}
            </div>
            <button onClick={place} disabled={placing} className="mt-2 w-full py-3 bg-coral text-white font-bold rounded-xl disabled:opacity-50">
              {placing ? "Placing..." : `Pay Now Rs. ${total}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
