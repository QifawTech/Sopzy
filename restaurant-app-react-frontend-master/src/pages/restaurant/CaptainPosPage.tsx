import { useState, useEffect, useCallback, useMemo } from "react";
import { Search, Plus, Minus, Trash2, Loader2, ShoppingCart, Check } from "lucide-react";
import { toast } from "sonner";
import { menuApi, orderApi, quoteApi, storeApi } from "@/lib/api";
import { formatCurrency, cn } from "@/lib/utils";
import { computeCharges, getStoredChargeConfig, type ChargeConfig } from "@/lib/charges";
import { getRole } from "@/lib/permissions";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { OrderStatusBadge } from "@/components/store-admin/orders/OrderStatusBadge";
import { useOrderQueue } from "@/hooks/useOrderQueue";
import type { MenuItem, MenuCategory, CartItem, Order, RestaurantMethod, RestaurantService } from "@/types";

const HIDDEN_STATUSES = new Set(["delivered", "cancelled", "rejected"]);
const orderKey = (order: Order): string => order.order_id || order._id;

const METHODS: { value: RestaurantMethod; label: string }[] = [
  { value: "dine_in", label: "Dine-in" },
  { value: "takeaway", label: "Takeaway" },
  { value: "delivery", label: "Delivery" },
];

export default function CaptainPosPage() {
  const storeId = localStorage.getItem("store_id") || "";
  // Captains only take dine-in orders; store admins get the full method selector.
  const isCaptain = getRole() === "captain";
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = sessionStorage.getItem("captain_cart");
    return saved ? JSON.parse(saved) : [];
  });
  const [method, setMethod] = useState<RestaurantMethod>("dine_in");
  const [tableNumber, setTableNumber] = useState("");
  const [mobile, setMobile] = useState("");
  const [isOrdering, setIsOrdering] = useState(false);

  const { orders } = useOrderQueue();
  // Seed from the localStorage snapshot for an instant render, then refresh from the
  // server so a config change (e.g. GST type) is reflected without re-login.
  const [chargeConfig, setChargeConfig] = useState<ChargeConfig>(() => getStoredChargeConfig());

  useEffect(() => {
    sessionStorage.setItem("captain_cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (!storeId) return;
    storeApi.getById(storeId).then((s) => setChargeConfig(s)).catch(() => {});
    Promise.all([menuApi.getCustomerMenu(storeId), menuApi.getPublicCategories(storeId)])
      .then(([menuResult, catResult]) => {
        const catMap = new Map(catResult.map((c) => [c._id, c.category_name]));
        setItems(menuResult.map((i) => ({ ...i, categoryName: catMap.get(i.category) })));
        setCategories(catResult);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [storeId]);

  const addToCart = useCallback((item: MenuItem): void => {
    setCart((prev) => {
      const existing = prev.find((c) => c.item_id === item._id);
      if (existing) return prev.map((c) => (c.item_id === item._id ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { item_id: item._id, item_name: item.name, item_price: item.price, quantity: 1 }];
    });
  }, []);

  const updateQuantity = useCallback((itemId: string, qty: number): void => {
    if (qty <= 0) setCart((prev) => prev.filter((c) => c.item_id !== itemId));
    else setCart((prev) => prev.map((c) => (c.item_id === itemId ? { ...c, quantity: qty } : c)));
  }, []);

  const cartSubtotal = cart.reduce((sum, item) => sum + item.item_price * item.quantity, 0);
  const charges = useMemo(
    () => computeCharges(chargeConfig, cartSubtotal, method === "delivery"),
    [chargeConfig, cartSubtotal, method]
  );

  const methodValid =
    method === "dine_in" ? tableNumber.trim() !== "" : method === "delivery" ? mobile.trim() !== "" : true;
  const canPlace = cart.length > 0 && methodValid && !isOrdering;

  const handlePlaceOrder = async (): Promise<void> => {
    if (!canPlace) return;
    setIsOrdering(true);
    try {
      const quoteResult = await quoteApi.createOrUpdate({
        quote_id: null,
        store: storeId,
        user_id: localStorage.getItem("user_id") || "captain",
        items: cart,
        quote_total: cartSubtotal,
      });
      const restaurant_service: RestaurantService = {
        method,
        ...(method === "dine_in" && tableNumber.trim() ? { table_number: tableNumber.trim() } : {}),
      };
      await orderApi.create({
        quote_id: quoteResult.quote_id,
        user_id: quoteResult.user_id,
        store: storeId,
        items: cart.map((i) => ({
          item_id: i.item_id,
          item_name: i.item_name,
          item_price: i.item_price,
          quantity: i.quantity,
          row_total: i.item_price * i.quantity,
        })),
        order_total: charges.total,
        payment_method: "cash",
        order_type: "pos",
        status: "pending",
        payment_status: "unpaid",
        customer_phone: mobile.trim() || undefined,
        restaurant_service,
      });
      toast.success(method === "dine_in" ? `Order placed for Table ${tableNumber.trim()}` : "Order placed");
      setCart([]);
      sessionStorage.removeItem("captain_cart");
      setTableNumber("");
      setMobile("");
    } catch {
      toast.error("Failed to place order");
    } finally {
      setIsOrdering(false);
    }
  };

  const filteredItems = items.filter((item) => {
    const matchCat = !selectedCategory || item.category === selectedCategory;
    const matchSearch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  const activeOrders = orders.filter((o) => !HIDDEN_STATUSES.has(o.status));

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "POS" }]} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search items..." className="w-full pl-9 pr-3 py-2 text-sm" />
            </div>
            <select value={selectedCategory || ""} onChange={(e) => setSelectedCategory(e.target.value || null)} className="px-3 py-2 text-sm">
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.category_name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 md:grid-cols-4 gap-3 content-start">
            {filteredItems.map((item) => {
              const inCart = cart.some((c) => c.item_id === item._id);
              return (
                <div
                  key={item._id}
                  onClick={() => addToCart(item)}
                  className={`bg-white rounded-lg border p-3 cursor-pointer transition-colors hover:border-heading/40 ${inCart ? "border-heading ring-1 ring-heading/20" : "border-card-border"}`}
                >
                  <div className="relative">
                    {item.image ? (
                      <img src={item.image} alt={item.name} className="w-full h-28 rounded-md object-cover mb-2" />
                    ) : (
                      <div className="w-full h-28 rounded-md bg-muted-bg mb-2" />
                    )}
                    {inCart && (
                      <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-heading flex items-center justify-center">
                        <Check size={12} className="text-white" />
                      </div>
                    )}
                  </div>
                  <p className="text-sm font-medium text-heading truncate">{item.name}</p>
                  <p className="text-xs text-subtle">{item.categoryName}</p>
                  <p className="text-sm font-semibold text-heading mt-2">{formatCurrency(item.price)}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-card-border h-fit sticky top-6">
          <div className="p-4 border-b border-card-border flex items-center gap-2">
            <ShoppingCart size={18} className="text-heading" />
            <h3 className="font-semibold text-heading">Order</h3>
            <span className="text-xs text-subtle">({cart.length} items)</span>
          </div>

          <div className="p-4 border-b border-card-border space-y-3">
            {!isCaptain && (
              <div className="grid grid-cols-3 gap-2">
                {METHODS.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => setMethod(m.value)}
                    className={cn(
                      "px-2 py-2 text-xs font-medium rounded-lg border transition-colors",
                      method === m.value ? "bg-heading text-white border-heading" : "border-card-border text-heading hover:bg-muted-bg"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              {method === "dine_in" && (
                <div>
                  <label className="text-xs font-medium text-heading mb-1 block">Table No.<span className="text-danger"> *</span></label>
                  <input type="text" value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} placeholder="e.g. 12" className="w-full px-3 py-2 text-sm rounded-lg border border-card-border" />
                </div>
              )}
              <div className={method === "dine_in" ? "" : "col-span-2"}>
                <label className="text-xs font-medium text-heading mb-1 block">
                  Mobile{method === "delivery" && <span className="text-danger"> *</span>}
                </label>
                <input type="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder={method === "delivery" ? "Required" : "Optional"} className="w-full px-3 py-2 text-sm rounded-lg border border-card-border" />
              </div>
            </div>
          </div>

          <div className="p-4 max-h-64 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="text-sm text-subtle text-center py-4">Add items to create an order</p>
            ) : (
              <div className="space-y-2">
                {cart.map((item) => (
                  <div key={item.item_id} className="flex items-center justify-between py-2 border-b border-card-border last:border-0">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-heading truncate">{item.item_name}</p>
                      <p className="text-xs text-subtle">{formatCurrency(item.item_price)} each</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => updateQuantity(item.item_id, item.quantity - 1)} className="w-6 h-6 flex items-center justify-center rounded bg-gray-100 hover:bg-gray-200 transition-colors"><Minus size={12} /></button>
                      <span className="text-xs font-medium w-5 text-center">{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.item_id, item.quantity + 1)} className="w-6 h-6 flex items-center justify-center rounded bg-heading text-white hover:opacity-90 transition-colors"><Plus size={12} /></button>
                      <button onClick={() => updateQuantity(item.item_id, 0)} className="text-danger hover:bg-red-50 rounded p-0.5"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {cart.length > 0 && (
            <div className="p-4 border-t border-card-border space-y-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-subtle">Subtotal</span>
                  <span className="font-medium text-heading">{formatCurrency(charges.subtotal)}</span>
                </div>
                {charges.gstAmount > 0 && !charges.gstInclusive && (
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">GST ({charges.gstPercent}%)</span>
                    <span className="font-medium text-heading">{formatCurrency(charges.gstAmount)}</span>
                  </div>
                )}
                {charges.deliveryFee > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">Delivery Fee</span>
                    <span className="font-medium text-heading">{formatCurrency(charges.deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 border-t border-card-border">
                  <span className="font-semibold text-heading">Total</span>
                  <span className="text-lg font-bold text-heading">{formatCurrency(charges.total)}</span>
                </div>
                {charges.gstAmount > 0 && charges.gstInclusive && (
                  <p className="text-xs text-subtle">Incl. GST ({charges.gstPercent}%): {formatCurrency(charges.gstAmount)}</p>
                )}
              </div>
              <button
                onClick={handlePlaceOrder}
                disabled={!canPlace}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isOrdering && <Loader2 size={16} className="animate-spin" />}
                Place Order
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-card-border">
        <div className="px-5 py-4 border-b border-card-border">
          <h3 className="text-sm font-semibold text-heading">Active Orders</h3>
        </div>
        <div className="p-4">
          {activeOrders.length === 0 ? (
            <p className="text-center text-sm text-subtle py-4">No active orders</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeOrders.map((order) => (
                <div key={orderKey(order)} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-card-border">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-heading truncate">{orderKey(order)}</p>
                    {order.restaurant_service?.table_number && (
                      <p className="text-xs text-subtle">Table {order.restaurant_service.table_number}</p>
                    )}
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
