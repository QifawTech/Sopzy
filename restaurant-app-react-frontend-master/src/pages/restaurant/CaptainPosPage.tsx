import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  X,
  Check,
  Loader2,
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Pause,
  Banknote,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { menuApi, orderApi, quoteApi, cafeApi } from "@/lib/api";
import type { CafeOrderItem } from "@/lib/api";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { buildHtmlReceipt, buildEscPosReceipt } from "@/lib/receipt";
import { printReceipt, preparePrintFrame, printHtmlIntoFrame, discardPrintFrame, getConnectionMode } from "@/lib/printer";
import { formatCurrency } from "@/lib/utils";
import { computeCharges, getStoredChargeConfig, type ChargeConfig } from "@/lib/charges";
import type { CartItem, MenuItem, Order, MenuCategory } from "@/types";
import type { ReceiptData } from "@/lib/receipt";

type Panel = "list" | "cash-bill-receipt";
type PaymentMethod = "cash" | "upi" | "split";

const round2 = (n: number) => Math.round(n * 100) / 100;

function buildReceiptFromOrder(order: Order | null, chargeConfig: ChargeConfig): ReceiptData | null {
  if (!order) return null;
  const storeName = localStorage.getItem("store_name") || "Store";
  const orderId = order.order_id || (order as any)._id || "";
  return {
    storeName,
    orderId,
    items: (order.items || []).map((item) => ({
      item_id: item.item_id,
      item_name: item.item_name,
      item_price: item.item_price,
      quantity: item.quantity,
      row_total: item.row_total,
    })),
    subtotal: order.subtotal,
    gstPercent: order.gst_percent,
    gstAmount: order.gst_amount,
    gstInclusive: order.gst_inclusive,
    deliveryFee: order.delivery_fee,
    total: order.order_total,
    date: order.created_at ? new Date(order.created_at).toLocaleString("en-IN") : new Date().toLocaleString("en-IN"),
    customerMobile: order.customer_phone || (order as any).customerMobile,
    paymentMethod: order.payment_method,
    cashAmount: order.cash_amount,
    upiAmount: order.upi_amount,
    isSplitPayment: order.is_split_payment,
  };
}

const CaptainPosPage: React.FC = () => {
  const storeId = localStorage.getItem("store_id") || "";
  const currentUserId = localStorage.getItem("user_id") || "";

  const getTakenByLabel = (takenBy: string | null | undefined) => {
    if (!takenBy) return "Admin";
    if (takenBy === currentUserId) return "Admin";
    return "Staff";
  };

  const [chargeConfig, setChargeConfig] = useState<ChargeConfig>(() => getStoredChargeConfig());
  const isCaptain = localStorage.getItem("user_role") === "captain";

  const [panel, setPanel] = useState<Panel>("list");
  const [cart, setCart] = useState<CartItem[]>(() => {
    const userId = localStorage.getItem("user_id") || "anon";
    const saved = sessionStorage.getItem(`captain_cart_${userId}`);
    return saved ? JSON.parse(saved) : [];
  });
  const [items, setItems] = useState<(MenuItem & { categoryName?: string })[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [heldOrders, setHeldOrders] = useState<CafeOrderItem[]>([]);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<Order | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [qrImageUrl, setQrImageUrl] = useState("");
  const [cashBill, setCashBill] = useState<any | null>(null);
  const [fullBillDetail, setFullBillDetail] = useState<Order | null>(null);
  const [amountCollected, setAmountCollected] = useState("");
  const [pollTimer, setPollTimer] = useState<ReturnType<typeof setInterval> | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [isSplitPayment, setIsSplitPayment] = useState(false);
  const [customerMobile, setCustomerMobile] = useState("");

  useEffect(() => {
    const userId = localStorage.getItem("user_id") || "anon";
    sessionStorage.setItem(`captain_cart_${userId}`, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (!storeId) return;
    setIsLoading(true);
    Promise.all([menuApi.getCustomerMenu(storeId), menuApi.getPublicCategories(storeId)])
      .then(([menuResult, catResult]: any) => {
        const catMap = new Map(catResult.map((c: any) => [c._id, c.category_name]));
        const menuArray: any[] = Array.isArray(menuResult) ? menuResult : (menuResult.items || []);
        setItems(
          menuArray
            .filter((i: any) => i.status && (!i.category || catMap.has(i.category)))
            .map((i: any) => ({ ...i, categoryName: catMap.get(i.category) }))
        );
        setCategories(catResult);
      })
      .catch((err: any) => {
        console.error("Failed to load menu:", err);
        toast.error("Failed to load menu");
      })
      .finally(() => setIsLoading(false));
  }, [storeId]);

  const fetchHeldOrders = useCallback(async () => {
    if (!storeId) return;
    try {
      const list = await cafeApi.listOrders();
      setHeldOrders(list.filter((o: any) => o.status === "held"));
    } catch (err) {
      console.error("Failed to fetch held orders:", err);
    }
  }, [storeId]);

  useEffect(() => {
    fetchHeldOrders();
    const interval = setInterval(fetchHeldOrders, 5000);
    return () => clearInterval(interval);
  }, [fetchHeldOrders]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCategory = !activeCategory || item.category === activeCategory;
      const matchesSearch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [items, activeCategory, searchQuery]);

  const subtotal = useMemo(
    () => cart.reduce((sum, i) => sum + i.item_price * i.quantity, 0),
    [cart]
  );

  const charges = useMemo(
    () => computeCharges(chargeConfig, subtotal, false),
    [chargeConfig, subtotal]
  );

  const addToCart = useCallback((item: MenuItem): void => {
    setCart((prev) => {
      const existing = prev.find((c) => c.item_id === item._id);
      if (existing) {
        return prev.map((c) => (c.item_id === item._id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          item_id: item._id,
          item_name: item.name,
          item_price: item.price,
          quantity: 1,
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((itemId: string, qty: number): void => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.item_id !== itemId));
    } else {
      setCart((prev) => prev.map((c) => (c.item_id === itemId ? { ...c, quantity: qty } : c)));
    }
  }, []);

  const handleConfirmPayment = async (): Promise<void> => {
    if (cart.length === 0) { toast.error("Cart is empty"); return; }
    const amt = parseFloat(amountCollected);
    if (paymentMethod === "cash" && (isNaN(amt) || amt < charges.total)) {
      toast.error("Enter a valid amount collected");
      return;
    }
    const finalAmount = isSplitPayment
      ? parseFloat(amountCollected) + Math.max(0, round2(charges.total - parseFloat(amountCollected || "0")))
      : (paymentMethod === "upi" ? charges.total : amt);
    // Safari only honours print dialogs tied to the click: pre-create the
    // print frame synchronously here, before any await breaks the gesture.
    let printFrame: HTMLIFrameElement | null = null;
    try {
      printFrame = preparePrintFrame();
    } catch {
      printFrame = null;
    }
    setIsProcessing(true);
    try {
      let activeOrderId = orderId;
      if (activeOrderId) {
        await cafeApi.resume(activeOrderId);
      } else {
        const quoteResult = await quoteApi.createOrUpdate({
          quote_id: null,
          store: storeId,
          user_id: localStorage.getItem("user_id") || "captain",
          items: cart,
          quote_total: subtotal,
        });
        const order = await orderApi.create({
          quote_id: quoteResult.quote_id,
          user_id: quoteResult.user_id,
          store: storeId,
          customer_phone: customerMobile || undefined,
          items: cart.map((i) => ({
            item_id: i.item_id,
            item_name: i.item_name,
            item_price: i.item_price,
            quantity: i.quantity,
            row_total: i.item_price * i.quantity,
          })),
          order_total: charges.total,
          payment_method: isSplitPayment ? "split" : (paymentMethod === "upi" ? "upi" : "cash"),
          order_type: isCaptain ? "captain_pos" : "pos",
          status: "pending",
          payment_status: "unpaid",
          restaurant_service: { method: "takeaway" }
        });
        activeOrderId = order.order_id;
        setOrderId(activeOrderId);
      }

      const splitOptions = isSplitPayment
        ? {
            cash_amount: parseFloat(amountCollected),
            upi_amount: Math.max(0, round2(charges.total - parseFloat(amountCollected))),
            is_split_payment: true,
          }
        : (paymentMethod === "upi" ? { is_split_payment: false } : undefined);
      const result = await cafeApi.collectPayment(activeOrderId, finalAmount, splitOptions);
      const detail = await orderApi.getAdminOrderDetail(storeId, activeOrderId);
      setFullBillDetail(detail);
      setCashBill(result);

      const receiptData = buildReceiptFromOrder(detail, chargeConfig);
      if (receiptData) {
        const html = buildHtmlReceipt(receiptData);
        const esc = buildEscPosReceipt(receiptData);
        try {
          if (printFrame && getConnectionMode() === "browser") {
            printHtmlIntoFrame(printFrame, html);
            printFrame = null; // frame removes itself after printing
          } else {
            discardPrintFrame(printFrame);
            printFrame = null;
            await printReceipt(esc, html);
          }
        } catch (err: unknown) {
          discardPrintFrame(printFrame);
          printFrame = null;
          toast.error(err instanceof Error ? err.message : "Printing failed");
        }
      } else {
        discardPrintFrame(printFrame);
        printFrame = null;
      }
      setPanel("cash-bill-receipt");
      fetchHeldOrders();
      setCart([]);
      sessionStorage.removeItem(`captain_cart_${localStorage.getItem("user_id") || "anon"}`);
      setOrderId(null);
      setOrderDetail(null);
      setAmountCollected("");
      setCustomerMobile("");
      setPaymentMethod("cash");
      setIsSplitPayment(false);
    } catch (e: unknown) {
      discardPrintFrame(printFrame);
      const msg = (e as any)?.response?.data?.detail || (e instanceof Error ? e.message : "Failed to confirm payment");
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleHold = async (): Promise<void> => {
    if (cart.length === 0) { toast.error("Cart is empty"); return; }
    setIsProcessing(true);
    try {
      const selectedPaymentMethod = isSplitPayment ? "split" : paymentMethod;
      if (orderId) {
        await cafeApi.updateHeldOrder(orderId, cart.map((i) => ({
          item_id: i.item_id,
          item_name: i.item_name,
          item_price: i.item_price,
          quantity: i.quantity,
          row_total: i.item_price * i.quantity,
        })), customerMobile || undefined, selectedPaymentMethod);
        toast.success(`Order ${orderId} updated`);
      } else {
        const quoteResult = await quoteApi.createOrUpdate({
          quote_id: null,
          store: storeId,
          user_id: localStorage.getItem("user_id") || "captain",
          items: cart,
          quote_total: subtotal,
        });
        await orderApi.create({
          quote_id: quoteResult.quote_id,
          user_id: quoteResult.user_id,
          store: storeId,
          customer_phone: customerMobile || undefined,
          items: cart.map((i) => ({
            item_id: i.item_id,
            item_name: i.item_name,
            item_price: i.item_price,
            quantity: i.quantity,
            row_total: i.item_price * i.quantity,
          })),
          order_total: charges.total,
          payment_method: selectedPaymentMethod,
          order_type: isCaptain ? "captain_pos" : "pos",
          status: "held",
          payment_status: "unpaid",
          restaurant_service: { method: "takeaway" }
        });
        toast.success(`Order held`);
      }
      setCart([]);
      sessionStorage.removeItem(`captain_cart_${localStorage.getItem("user_id") || "anon"}`);
      setOrderDetail(null);
      setCustomerMobile("");
      setPaymentMethod("cash");
      setIsSplitPayment(false);
      setAmountCollected("");
      fetchHeldOrders();
    } catch (e: unknown) {
      const msg = (e as any)?.response?.data?.detail || (e instanceof Error ? e.message : "Failed to hold order");
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResumeHeld = async (heldOrderId: string): Promise<void> => {
    setIsProcessing(true);
    try {
      const order = await orderApi.getAdminOrderDetail(storeId, heldOrderId);
      setOrderId(heldOrderId);
      setOrderDetail(order);
      setCustomerMobile(order.customer_phone || "");
      const pm = order.payment_method as PaymentMethod;
      if (pm === "split") {
        setIsSplitPayment(true);
        setPaymentMethod("cash");
      } else if (pm === "cash" || pm === "upi") {
        setIsSplitPayment(false);
        setPaymentMethod(pm);
      } else {
        setIsSplitPayment(false);
        setPaymentMethod("cash");
      }
      if (order.items) {
        setCart(
          order.items.map((it: any) => ({
            item_id: it.item_id,
            item_name: it.item_name,
            item_price: it.item_price,
            quantity: it.quantity,
          }))
        );
      }
      setPanel("list");
      toast.success("Order resumed");
    } catch {
      toast.error("Failed to resume order");
    } finally {
      setIsProcessing(false);
    }
  };

  const goToList = useCallback(() => {
    setPanel("list");
    setOrderId(null);
    setOrderDetail(null);
    setCashBill(null);
    setQrImageUrl("");
    setAmountCollected("");
    setCustomerMobile("");
    setPaymentMethod("cash");
    setIsSplitPayment(false);
    setCart([]);
    sessionStorage.removeItem(`captain_cart_${localStorage.getItem("user_id") || "anon"}`);
    if (pollTimer) { clearInterval(pollTimer); setPollTimer(null); }
  }, [pollTimer]);

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Create Order" }]} />
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold text-heading">{isCaptain ? "Captain POS" : "POS"}</h1>
        <span className="text-sm text-subtle">{localStorage.getItem("store_name") || "Store"}</span>
      </div>

      {panel === "list" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0 overflow-hidden">
          <div className="lg:col-span-2 flex flex-col gap-4 min-h-0 overflow-hidden">
            <div className="flex flex-wrap gap-3 sticky top-0 z-10 bg-white pb-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search items..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-card-border rounded-lg"
                />
              </div>
              <select
                value={activeCategory || ""}
                onChange={(e) => setActiveCategory(e.target.value || null)}
                className="px-3 py-2 text-sm border border-card-border rounded-lg"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>{c.category_name}</option>
                ))}
              </select>
            </div>

            <div className="overflow-y-auto flex-1 min-h-0 grid grid-cols-3 md:grid-cols-4 gap-3 content-start pr-1">
              {isLoading ? (
                <div className="col-span-full flex items-center justify-center py-10">
                  <Loader2 size={24} className="animate-spin text-heading" />
                </div>
              ) : filteredItems.length === 0 ? (
                <p className="col-span-full text-center text-sm text-subtle py-10">No items found</p>
              ) : (
                filteredItems.map((item) => {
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
                      <p className="text-xs text-subtle">{(item as any).categoryName}</p>
                      <p className="text-sm font-semibold text-heading mt-2">{formatCurrency(item.price)}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-card-border flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-4 flex-1 min-h-0 overflow-y-auto">
              <div className="flex items-center gap-2 mb-3">
                <ShoppingCart size={18} className="text-heading" />
                <h3 className="font-semibold text-heading">Order Summary</h3>
                <span className="text-xs text-subtle">({cart.length} items)</span>
              </div>
              {cart.length === 0 ? (
                <p className="text-sm text-subtle text-center py-4">Add items to create an order</p>
              ) : (
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div key={item.item_id} className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-heading font-medium truncate">{item.item_name}</p>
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
              {cart.length > 0 && (
                <div className="mt-4 space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-heading">
                      Customer Mobile <span className="text-xs text-subtle">(optional)</span>
                    </label>
                    <input
                      type="tel"
                      value={customerMobile}
                      onChange={(e) => setCustomerMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="Enter mobile number"
                      className="w-full px-3 py-2 text-sm border border-card-border rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-subtle">Subtotal</span>
                      <span className="font-medium text-heading">{formatCurrency(charges.subtotal)}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-card-border">
                      <span className="font-semibold text-heading">Total</span>
                      <span className="text-lg font-bold text-heading">{formatCurrency(charges.total)}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-heading">Choose Payment</span>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <span className="text-xs text-subtle">Split</span>
                        <div
                          onClick={() => {
                            const next = !isSplitPayment;
                            setIsSplitPayment(next);
                            if (next) {
                              setPaymentMethod("split");
                            } else {
                              setPaymentMethod("cash");
                            }
                          }}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-coral ${isSplitPayment ? "bg-coral" : "bg-gray-300"}`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform duration-200 ease-in-out ${isSplitPayment ? "translate-x-4" : "translate-x-0.5"}`}
                          />
                        </div>
                      </label>
                    </div>
                    {!isSplitPayment && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => setPaymentMethod("cash")}
                          className={`flex items-center justify-center gap-2 px-3 py-3 rounded-lg font-medium transition-colors ${paymentMethod === "cash" ? "bg-coral text-white" : "bg-coral/10 text-coral border border-coral/30 hover:bg-coral/20"}`}
                        >
                          <Banknote size={16} /> Cash
                        </button>
                        <button
                          onClick={() => setPaymentMethod("upi")}
                          className={`flex items-center justify-center gap-2 px-3 py-3 rounded-lg font-medium transition-colors ${paymentMethod === "upi" ? "bg-blue-600 text-white" : "bg-blue-100 text-blue-700 border border-blue-300 hover:bg-blue-200"}`}
                        >
                          <Smartphone size={16} /> UPI QR
                        </button>
                      </div>
                    )}
                  </div>

                  {paymentMethod === "cash" && !isSplitPayment && (
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-heading">Amount Collected</label>
                      <input
                        type="number"
                        value={amountCollected}
                        onChange={(e) => setAmountCollected(e.target.value)}
                        placeholder="Enter amount"
                        className="w-full px-3 py-2 text-lg border border-card-border rounded-lg"
                      />
                      <div className="grid grid-cols-4 gap-2">
                        {[100, 200, 500, 1000].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setAmountCollected(String(val))}
                            className="px-2 py-1.5 border border-card-border rounded-lg text-xs font-medium text-heading hover:bg-muted-bg transition-colors"
                          >
                            {formatCurrency(val)}
                          </button>
                        ))}
                      </div>
                      {(() => {
                        const amt = parseFloat(amountCollected);
                        if (!isNaN(amt) && amt >= charges.total) {
                          return (
                            <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                              <p className="text-sm text-green-700">Balance to return: <strong>{formatCurrency(amt - charges.total)}</strong></p>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  )}

                  {paymentMethod === "upi" && !isSplitPayment && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-sm text-blue-700">Collect <strong>{formatCurrency(charges.total)}</strong> via UPI QR</p>
                    </div>
                  )}

                  {isSplitPayment && (
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-heading">Cash Amount</label>
                      <input
                        type="number"
                        value={amountCollected}
                        onChange={(e) => setAmountCollected(e.target.value)}
                        placeholder="Enter cash amount"
                        className="w-full px-3 py-2 text-lg border border-card-border rounded-lg"
                      />
                      <div className="grid grid-cols-4 gap-2">
                        {[100, 200, 500, 1000].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setAmountCollected(String(val))}
                            className="px-2 py-1.5 border border-card-border rounded-lg text-xs font-medium text-heading hover:bg-muted-bg transition-colors"
                          >
                            {formatCurrency(val)}
                          </button>
                        ))}
                      </div>
                      {(() => {
                        const cashAmt = parseFloat(amountCollected) || 0;
                        const upiAmt = Math.max(0, round2(charges.total - cashAmt));
                        if (cashAmt > 0 && cashAmt < charges.total) {
                          return (
                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                              <p className="text-sm text-blue-700">UPI Amount: <strong>{formatCurrency(upiAmt)}</strong></p>
                              <p className="text-xs text-blue-600 mt-1">Total: {formatCurrency(cashAmt + upiAmt)}</p>
                            </div>
                          );
                        }
                        if (cashAmt > 0 && Math.abs(cashAmt + upiAmt - charges.total) < 0.01) {
                          return (
                            <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                              <p className="text-sm text-green-700">UPI Amount: <strong>{formatCurrency(upiAmt)}</strong></p>
                              {upiAmt > 0 && <p className="text-xs text-green-600 mt-1">Collect UPI first</p>}
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  )}

                  {isCaptain && (
                    <button
                      onClick={handleHold}
                      disabled={isProcessing}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-yellow-700 border border-yellow-400 rounded-lg hover:bg-yellow-50 disabled:opacity-50 transition-colors text-sm font-medium"
                    >
                      <Pause size={14} /> Hold Order
                    </button>
                  )}
                  <button
                    onClick={handleConfirmPayment}
                    disabled={isProcessing || (() => {
                      if (isSplitPayment) {
                        const cashAmt = parseFloat(amountCollected);
                        if (isNaN(cashAmt) || cashAmt <= 0 || cashAmt > charges.total) return true;
                        const upiAmt = charges.total - cashAmt;
                        if (upiAmt < 0) return true;
                        return false;
                      }
                      return paymentMethod === "cash" && (parseFloat(amountCollected) < charges.total || !amountCollected);
                    })()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {isProcessing && <Loader2 size={16} className="animate-spin" />}
                    Confirm Payment
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {panel === "list" && heldOrders.length > 0 && (
        <div className="mt-4 shrink-0">
          <h3 className="text-sm font-semibold text-heading mb-2">Held Orders</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {heldOrders.map((o) => (
              <button
                key={o.order_id}
                onClick={() => handleResumeHeld(o.order_id)}
                className="p-3 bg-white border border-card-border rounded-lg text-left hover:bg-muted-bg"
              >
                <p className="text-sm font-semibold text-heading">#{o.order_id.toUpperCase()}</p>
                <p className="text-xs text-subtle">{formatCurrency(o.order_total)} · {o.items_count} items</p>
                <p className="text-xs text-subtle">By: {o.taken_by_name || "Unknown"}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {panel === "cash-bill-receipt" && cashBill && (
        <>
          <div className="flex items-center gap-3 mb-4">
            <button onClick={goToList} className="p-2 hover:bg-gray-100 rounded-lg"><X size={20} /></button>
            <h2 className="text-lg font-semibold text-heading">Bill Receipt</h2>
          </div>

          <div className="bg-white rounded-xl border border-card-border p-6 max-w-md mx-auto">
            <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
              <Check size={32} className="text-green-600" />
            </div>
            <h3 className="text-lg font-semibold text-heading text-center">Payment Successful</h3>
            <p className="text-sm text-subtle mb-6 text-center">Order #{cashBill.order_id.toUpperCase()}</p>

            <div className="space-y-2 border-t border-b border-card-border py-4 mb-4">
              {fullBillDetail?.customer_phone && (
                <div className="flex justify-between text-sm">
                  <span className="text-subtle">Mobile</span>
                  <span className="font-medium text-heading">{fullBillDetail.customer_phone}</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-subtle">Payment</span>
                <span className="font-medium text-heading capitalize">
                  {cashBill.is_split_payment ? "Cash + UPI" : (fullBillDetail?.payment_method || paymentMethod)}
                </span>
              </div>
              {cashBill.is_split_payment ? (
                <>
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">Cash</span>
                    <span className="font-medium text-heading">{formatCurrency(cashBill.cash_amount || 0)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">UPI</span>
                    <span className="font-medium text-heading">{formatCurrency(cashBill.upi_amount || 0)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">Order Total</span>
                    <span className="font-medium text-heading">{formatCurrency(cashBill.order_total)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle">Amount Collected</span>
                    <span className="font-medium text-heading">{formatCurrency(cashBill.amount_collected)}</span>
                  </div>
                  {cashBill.balance_returned !== 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-subtle">Balance Returned</span>
                      <span className="font-medium text-heading">{formatCurrency(cashBill.balance_returned)}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <button
              onClick={() => {
                try {
                  const receiptData = buildReceiptFromOrder(fullBillDetail, chargeConfig);
                  if (!receiptData) return;
                  const html = buildHtmlReceipt(receiptData);
                  const esc = buildEscPosReceipt(receiptData);
                  printReceipt(esc, html).catch((err: unknown) => {
                    toast.error(err instanceof Error ? err.message : "Printing failed");
                  });
                } catch (err: unknown) {
                  toast.error(err instanceof Error ? err.message : "Printing failed");
                }
              }}
              disabled={!fullBillDetail}
              className="w-full mb-2 px-4 py-2.5 border border-card-border rounded-lg hover:bg-muted-bg transition-colors text-sm font-medium text-heading disabled:opacity-50"
            >
              Print Receipt
            </button>
            <button onClick={goToList} className="w-full px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover transition-colors">
              Done
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default CaptainPosPage;
