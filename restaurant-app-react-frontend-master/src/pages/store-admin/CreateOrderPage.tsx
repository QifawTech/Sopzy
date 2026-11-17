import { useState, useEffect, useCallback, useRef, useMemo } from "react";
//import { Search, Plus, Minus, Trash2, Loader2, ShoppingCart, X, CheckCircle2, Banknote, QrCode, Check } from "lucide-react";
import { Search, Plus, Minus, Trash2, Loader2, ShoppingCart, X, CheckCircle2, Check } from "lucide-react";
import { toast } from "sonner";
import { menuApi, orderApi, quoteApi, paymentApi, storeApi } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { computeCharges, getStoredChargeConfig, type ChargeConfig } from "@/lib/charges";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { TeaAppOrdersPanel } from "@/components/store-admin/orders/TeaAppOrdersPanel";
import { reconnectSerial, reconnectBluetooth, printReceipt, getConnectionMode } from "@/lib/printer";
import { buildEscPosReceipt, buildHtmlReceipt } from "@/lib/receipt";
import type { MenuItem, MenuCategory, CartItem, PaymentMethod, QRInitiateResponse, Order } from "@/types";

type PaymentStep = "qr" | "success";

export default function CreateOrderPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const isTeaShop = (() => {
    try {
      return JSON.parse(localStorage.getItem("store") || "{}")?.type === "tea_shop";
    } catch {
      return false;
    }
  })();
  const [posEnabled, setPosEnabled] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("store") || "{}")?.pos_enabled !== false;
    } catch {
      return true;
    }
  });
  const isAppOnly = !posEnabled;
  const showRunningOrders = isTeaShop || isAppOnly;
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = sessionStorage.getItem("admin_cart");
    return saved ? JSON.parse(saved) : [];
  });
  const [appOrders, setAppOrders] = useState<Order[]>([]);
  const [isOrdering, setIsOrdering] = useState(false);
  // Seed from the localStorage snapshot, then refresh from the server so a config
  // change (e.g. GST type) is reflected without re-login.
  const [chargeConfig, setChargeConfig] = useState<ChargeConfig>(() => getStoredChargeConfig());

  const [showPaymentPopup, setShowPaymentPopup] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paymentStep, setPaymentStep] = useState<PaymentStep>("qr");
  const [qrData, setQrData] = useState<QRInitiateResponse | null>(null);
  const [qrExpiry, setQrExpiry] = useState(0);
  const [orderSuccess, setOrderSuccess] = useState<{ orderId: string; orderTotal: number; transactionId?: string } | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    sessionStorage.setItem("admin_cart", JSON.stringify(cart));
  }, [cart]);

  const loadAppOrders = useCallback(async (): Promise<void> => {
    if (!showRunningOrders || !storeId) return;
    try {
      const today = await orderApi.getToday(storeId);
      setAppOrders(
        today.filter(
          (o) =>
            o.order_type === "app" &&
            o.restaurant_service?.method === "delivery" &&
            !["handed_over", "delivered", "cancelled", "rejected"].includes(o.status)
        )
      );
    } catch {
      // app-order polling must not break the POS
    }
  }, [showRunningOrders, storeId]);

  useEffect(() => {
    if (!showRunningOrders) return;
    void loadAppOrders();
    const timer = window.setInterval(() => void loadAppOrders(), 10000);
    return () => window.clearInterval(timer);
  }, [showRunningOrders, loadAppOrders]);

  useEffect(() => {
    if (!storeId) return;
    storeApi.getById(storeId).then((s) => {
      setChargeConfig(s);
      setPosEnabled(s.pos_enabled !== false);
    }).catch(() => {});
    Promise.all([menuApi.getAdminMenu(storeId, 1, 100, true), menuApi.getCategories(storeId, 1, 100, true)])
      .then(([menuResult, catResult]) => {
        const activeCategoryIds = new Set(catResult.items.map((c) => c._id));
        const catMap = new Map(catResult.items.map((c) => [c._id, c.category_name]));
        setItems(menuResult.items.filter((i) => i.status && (!i.category || activeCategoryIds.has(i.category))).map((i) => ({ ...i, categoryName: catMap.get(i.category) })));
        setCategories(catResult.items);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [storeId]);

  useEffect(() => {
    const mode = getConnectionMode();
    if (mode === "serial") reconnectSerial().catch(() => {});
    if (mode === "bluetooth") reconnectBluetooth().catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const storeName = localStorage.getItem("store_name") || "Store";
  const gstin = (() => {
    try {
      return JSON.parse(localStorage.getItem("store") || "{}").gstin || "";
    } catch {
      return "";
    }
  })();

  const autoPrintReceipt = async (
    orderId: string,
    orderTotal: number,
    cartItems: CartItem[],
    bill: ReturnType<typeof computeCharges>
  ): Promise<void> => {
    const receiptData = {
      storeName,
      orderId,
      items: cartItems.map((c) => ({
        item_id: c.item_id,
        item_name: c.item_name,
        item_price: c.item_price,
        quantity: c.quantity,
        row_total: c.item_price * c.quantity,
        variant: c.variant,
        addons: c.addons,
      })),
      subtotal: bill.subtotal,
      gstPercent: bill.gstPercent,
      gstAmount: bill.gstAmount,
      gstInclusive: bill.gstInclusive,
      gstExempt: bill.gstExempt,
      cgstAmount: bill.cgstAmount,
      sgstAmount: bill.sgstAmount,
      gstin,
      total: orderTotal,
      date: new Date().toLocaleString("en-IN"),
    };

    try {
      await printReceipt(buildEscPosReceipt(receiptData), buildHtmlReceipt(receiptData));
    } catch {
      toast.error("Receipt printing failed");
    }
  };

  const addToCart = useCallback((item: MenuItem): void => {
    setCart((prev) => {
      const existing = prev.find((c) => c.item_id === item._id);
      if (existing) return prev.map((c) => c.item_id === item._id ? { ...c, quantity: c.quantity + 1 } : c);
      return [...prev, { item_id: item._id, item_name: item.name, item_price: item.price, quantity: 1 }];
    });
  }, []);

  const updateQuantity = useCallback((itemId: string, qty: number): void => {
    if (qty <= 0) setCart((prev) => prev.filter((c) => c.item_id !== itemId));
    else setCart((prev) => prev.map((c) => c.item_id === itemId ? { ...c, quantity: qty } : c));
  }, []);

  const cartTotal = cart.reduce((sum, item) => sum + item.item_price * item.quantity, 0);
  // Generic POS has no delivery method, so delivery fee never applies here; GST does.
  const charges = useMemo(() => computeCharges(chargeConfig, cartTotal, false), [chargeConfig, cartTotal]);

  const stopPollingAndTimer = (): void => {
    if (pollingRef.current) { clearInterval(pollingRef.current); pollingRef.current = null; }
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };

  const closePaymentPopup = (): void => {
    stopPollingAndTimer();
    setShowPaymentPopup(false);
    setPaymentStep("qr");
    setPaymentMethod("cash");
    setQrData(null);
    setQrExpiry(0);
  };

  const createOrderAndQuote = async (method: PaymentMethod): Promise<string> => {
    const quoteResult = await quoteApi.createOrUpdate({
      quote_id: null,
      store: storeId,
      user_id: localStorage.getItem("user_id") || "admin",
      items: cart,
      quote_total: cartTotal,
    });
    const isCash = method === "cash";
    const result = await orderApi.create({
      quote_id: quoteResult.quote_id,
      user_id: quoteResult.user_id,
      store: storeId,
      items: cart.map((item) => ({ item_id: item.item_id, item_name: item.item_name, item_price: item.item_price, quantity: item.quantity, row_total: item.item_price * item.quantity })),
      order_total: charges.total,
      payment_method: method,
      order_type: "pos",
      status: isCash ? "confirmed" : "pending",
      payment_status: isCash ? "paid" : "unpaid",
    });
    return result.order_id;
  };

  const startPolling = (
    orderId: string,
    cartSnapshot: CartItem[],
    total: number,
    bill: ReturnType<typeof computeCharges>
  ): void => {
    pollingRef.current = setInterval(async () => {
      try {
        const status = await paymentApi.getStatus(orderId);
        if (status.payment_status === "paid") {
          stopPollingAndTimer();
          setPaymentStep("success");
          setOrderSuccess({ orderId, orderTotal: total, transactionId: status.transaction_id || undefined });
          await autoPrintReceipt(orderId, total, cartSnapshot, bill);
          orderApi.markPrinted(orderId).catch(() => {});
          setCart([]);
        }
      } catch {
        // continue polling
      }
    }, 3000);
  };

  const startCountdown = (seconds: number): void => {
    setQrExpiry(seconds);
    timerRef.current = setInterval(() => {
      setQrExpiry((prev) => {
        if (prev <= 1) {
          stopPollingAndTimer();
          toast.error("QR code expired. Please try again.");
          closePaymentPopup();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleConfirmPayment = async (): Promise<void> => {
    if (cart.length === 0) return;
    setIsOrdering(true);
    try {
      if (paymentMethod === "cash") {
        const orderId = await createOrderAndQuote("cash");
        toast.success("Order created successfully");
        await autoPrintReceipt(orderId, charges.total, cart, charges);
        orderApi.markPrinted(orderId).catch(() => {});
        setCart([]);
      } else {
        const cartSnapshot = [...cart];
        const orderId = await createOrderAndQuote("upi");
        const qr = await paymentApi.qrInitiate(orderId);
        setQrData(qr);
        setPaymentStep("qr");
        setShowPaymentPopup(true);
        startPolling(orderId, cartSnapshot, charges.total, charges);
        startCountdown(qr.expires_in);
      }
    } catch {
      toast.error("Failed to create order");
    } finally {
      setIsOrdering(false);
    }
  };

  const handleSuccessDone = (): void => {
    setOrderSuccess(null);
    closePaymentPopup();
  };

  const filteredItems = items.filter((item) => {
    const matchCat = !selectedCategory || item.category === selectedCategory;
    const matchSearch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  const formatTime = (seconds: number): string => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  if (isAppOnly) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: storeName }, { label: "Running Orders" }]} />
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-heading">Running Orders</h1>
        </div>
        {appOrders.length === 0 ? (
          <p className="text-sm text-subtle text-center py-10">No running orders right now.</p>
        ) : (
          <TeaAppOrdersPanel orders={appOrders} onChanged={() => void loadAppOrders()} />
        )}
      </div>
    );
  }

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;

  return (
    <div className={isTeaShop ? "flex flex-col h-[calc(100vh-4rem)] gap-4" : "space-y-6"}>
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Orders", path: "/store-admin/orders" }, { label: "Create Order" }]} />
      <div className={`grid grid-cols-1 lg:grid-cols-3 gap-6 ${isTeaShop ? "flex-1 min-h-0 overflow-hidden" : ""}`}>
        <div className={`lg:col-span-2 flex flex-col gap-4 ${isTeaShop ? "min-h-0 overflow-hidden" : ""}`}>
          <div className="flex flex-wrap gap-3 sticky top-0 z-10">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search items..." className="w-full pl-9 pr-3 py-2 text-sm" />
            </div>
            <select value={selectedCategory || ""} onChange={(e) => setSelectedCategory(e.target.value || null)} className="px-3 py-2 text-sm">
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.category_name}</option>)}
            </select>
          </div>
          <div className={`overflow-y-auto grid grid-cols-3 md:grid-cols-4 gap-3 content-start ${isTeaShop ? "flex-1 min-h-0" : "max-h-[calc(100vh-220px)]"}`}>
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

        <div className={`bg-white rounded-xl border border-card-border ${isTeaShop ? "flex flex-col h-full min-h-0 overflow-hidden" : "h-fit sticky top-6"}`}>
          <div className="p-4 border-b border-card-border flex items-center gap-2">
            <ShoppingCart size={18} className="text-heading" />
            <h3 className="font-semibold text-heading">Order Summary</h3>
            <span className="text-xs text-subtle">({cart.length} items)</span>
          </div>
          <div className={`p-4 ${isTeaShop ? "flex-1 min-h-0 overflow-y-auto" : "max-h-80 overflow-y-auto"}`}>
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
                      <div className="flex items-center gap-1">
                        <button onClick={() => updateQuantity(item.item_id, item.quantity - 1)} className="w-6 h-6 flex items-center justify-center rounded bg-gray-100 hover:bg-gray-200 transition-colors"><Minus size={12} /></button>
                        <span className="text-xs font-medium w-5 text-center">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.item_id, item.quantity + 1)} className="w-6 h-6 flex items-center justify-center rounded bg-heading text-white hover:opacity-90 transition-colors"><Plus size={12} /></button>
                      </div>
                      <span className="text-sm font-medium w-16 text-right">{formatCurrency(item.item_price * item.quantity)}</span>
                      <button onClick={() => updateQuantity(item.item_id, 0)} className="text-danger hover:bg-red-50 rounded p-0.5"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {cart.length > 0 && (
            <div className="p-4 border-t border-card-border space-y-3 shrink-0">
              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-subtle">Subtotal</span>
                  <span className="font-medium text-heading">
                    {formatCurrency(charges.gstInclusive ? charges.subtotal - charges.gstAmount : charges.subtotal)}
                  </span>
                </div>
                {charges.gstAmount > 0 && (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-subtle">{charges.gstInclusive ? "Incl. CGST" : "CGST"} ({charges.gstPercent / 2}%)</span>
                      <span className="font-medium text-heading">{formatCurrency(charges.cgstAmount)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-subtle">{charges.gstInclusive ? "Incl. SGST" : "SGST"} ({charges.gstPercent / 2}%)</span>
                      <span className="font-medium text-heading">{formatCurrency(charges.sgstAmount)}</span>
                    </div>
                  </>
                )}
                {charges.gstExempt && (
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">GST</span>
                    <span className="font-medium text-heading">Exempt</span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 border-t border-card-border">
                  <span className="font-semibold text-heading">Total</span>
                  <span className="text-lg font-bold text-heading">{formatCurrency(charges.total)}</span>
                </div>
              </div>
              {/* <div className="flex justify-center gap-4 py-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="payment" checked={paymentMethod === "cash"} onChange={() => setPaymentMethod("cash")} className="accent-heading" />
                  <Banknote size={18} className="text-subtle" />
                  <span className="text-base font-medium text-heading">Cash</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="payment" checked={paymentMethod === "upi"} onChange={() => setPaymentMethod("upi")} className="accent-heading" />
                  <QrCode size={18} className="text-subtle" />
                  <span className="text-base font-medium text-heading">UPI</span>
                </label>
              </div> */}
              <button
                onClick={handleConfirmPayment}
                disabled={isOrdering}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
              >
                {isOrdering && <Loader2 size={16} className="animate-spin" />}
                Create Order
              </button>
            </div>
          )}
        </div>
      </div>

      {isTeaShop && appOrders.length > 0 && (
        <div className="shrink-0">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-heading">Running Orders</h3>
          </div>
          <TeaAppOrdersPanel
            orders={appOrders}
            onChanged={() => void loadAppOrders()}
          />
        </div>
      )}

      {showPaymentPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/50" />
          <div className="relative bg-white rounded-xl shadow-lg w-full max-w-sm mx-4">

            {paymentStep === "qr" && qrData && (
              <>
                <div className="flex items-center justify-between p-4 border-b border-card-border">
                  <h3 className="text-lg font-semibold text-heading">Scan to Pay</h3>
                  <button onClick={closePaymentPopup} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
                </div>
                <div className="p-6 flex flex-col items-center space-y-4">
                  <div className="bg-white p-4 rounded-xl border border-card-border">
                    <img src={`data:image/png;base64,${qrData.qr_string}`} alt="UPI QR Code" className="w-[200px] h-[200px]" />
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-heading">{formatCurrency(charges.total)}</p>
                    <p className="text-sm text-subtle mt-1">Scan QR code with any UPI app</p>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-muted-bg rounded-full">
                    <div className={`w-2 h-2 rounded-full ${qrExpiry > 60 ? "bg-green-500" : qrExpiry > 30 ? "bg-yellow-500" : "bg-red-500"} animate-pulse`} />
                    <span className="text-sm font-medium text-heading">Expires in {formatTime(qrExpiry)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-subtle">
                    <Loader2 size={14} className="animate-spin" />
                    <span className="text-xs">Waiting for payment...</span>
                  </div>
                  <button
                    onClick={closePaymentPopup}
                    className="w-full px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}

            {paymentStep === "success" && orderSuccess && (
              <div className="p-6 flex flex-col items-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center">
                  <CheckCircle2 size={32} className="text-green-600" />
                </div>
                <div className="text-center">
                  <h3 className="text-lg font-semibold text-heading">Order Created</h3>
                  <p className="text-sm text-subtle mt-1">Payment received successfully</p>
                </div>
                <div className="w-full space-y-2 bg-muted-bg rounded-lg p-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">Order ID</span>
                    <span className="font-medium text-heading">{orderSuccess.orderId}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">Amount</span>
                    <span className="font-medium text-heading">{formatCurrency(orderSuccess.orderTotal)}</span>
                  </div>
                  {orderSuccess.transactionId && (
                    <div className="flex justify-between text-sm">
                      <span className="text-subtle">Transaction ID</span>
                      <span className="font-medium text-heading text-right break-all">{orderSuccess.transactionId}</span>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleSuccessDone}
                  className="w-full px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover transition-colors"
                >
                  Done
                </button>
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
