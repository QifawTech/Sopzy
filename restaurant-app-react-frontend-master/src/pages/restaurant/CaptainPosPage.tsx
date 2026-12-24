import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { menuApi, orderApi, quoteApi, cafeApi, storeApi, deliveryApi, tspApi } from "@/lib/api";
import { TspQrDialog } from "@/components/pos/TspQrDialog";
import type { CafeOrderItem } from "@/lib/api";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { buildHtmlReceipt, buildEscPosReceipt } from "@/lib/receipt";
import {
  printReceipt,
  preparePrintFrame,
  printHtmlIntoFrame,
  discardPrintFrame,
  getConnectionMode,
  reconnectSerial,
  reconnectBluetooth,
  isWebSerialSupported,
  isWebBluetoothSupported,
} from "@/lib/printer";
import { formatCurrency } from "@/lib/utils";
import { computeCharges, getStoredChargeConfig, type ChargeConfig } from "@/lib/charges";
import type { CartItem, MenuItem, MenuItemAddOn, Order, MenuCategory } from "@/types";
import type { ReceiptData } from "@/lib/receipt";
import { ItemDetailSheet } from "@/components/shop/ItemDetailSheet";

type Panel = "list" | "cash-bill-receipt";
type PaymentMethod = "cash" | "upi" | "split";

// Hold flow kept for later — hidden for now (owner's call).
const HOLD_ENABLED = true;

const round2 = (n: number) => Math.round(n * 100) / 100;

function beep(): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // audio not available — toast is enough
  }
}

const runningLineTag = (status: string): string => {
  if (status === "pending") return "Sent to kitchen";
  if (status === "confirmed") return "Confirmed";
  if (status === "preparing") return "Preparing";
  if (status === "ready") return "Ready";
  if (status === "held") return "Held";
  return status;
};

function buildReceiptFromOrder(order: Order | null, chargeConfig: ChargeConfig): ReceiptData | null {
  if (!order) return null;
  const storeName = localStorage.getItem("store_name") || "Store";
  const gstin = (() => {
    try {
      return JSON.parse(localStorage.getItem("store") || "{}").gstin || "";
    } catch {
      return "";
    }
  })();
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
      variant: item.variant,
      addons: item.addons,
    })),
    subtotal: order.subtotal,
    gstPercent: order.gst_percent,
    gstAmount: order.gst_amount,
    gstInclusive: order.gst_inclusive,
    gstExempt: order.gst_exempt,
    cgstAmount: order.cgst_amount,
    sgstAmount: order.sgst_amount,
    gstin,
    deliveryFee: order.delivery_fee,
    discountAmount: order.discount_amount ?? 0,
    freeDelivery: !!order.free_delivery_by_store,
    walletAmount: order.wallet_amount ?? 0,
    couponAmount: order.coupon_amount ?? 0,
    couponCode: order.coupon_code ?? "",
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
  const [openOrders, setOpenOrders] = useState<Order[]>([]);
  const [prepOrder, setPrepOrder] = useState<Order | null>(null);
  const [prepMins, setPrepMins] = useState("20");
  const prevStatuses = useRef<Map<string, string>>(new Map());
  const primed = useRef(false);
  const [addTargetId, setAddTargetId] = useState<string>("");
  const [payTarget, setPayTarget] = useState<Order | null>(null);
  const targetOrder = openOrders.find((o) => o.order_id === addTargetId) ?? null;
  const [orderId, setOrderId] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<Order | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [qrImageUrl, setQrImageUrl] = useState("");
  // TSP auto-QR. OFF = manual flow below untouched.
  const [autoQr, setAutoQr] = useState(false);
  const [qrPay, setQrPay] = useState<{ url: string; ref: string; pgOrderId: string; amount: number; orderId: string; printFrame: HTMLIFrameElement | null } | null>(null);
  useEffect(() => {
    if (!storeId) return;
    tspApi.config(storeId).then((c) => setAutoQr(!!c.auto_qr)).catch(() => {});
  }, [storeId]);
  const [cashBill, setCashBill] = useState<any | null>(null);
  const [fullBillDetail, setFullBillDetail] = useState<Order | null>(null);
  const [amountCollected, setAmountCollected] = useState("");
  const [discountInput, setDiscountInput] = useState("");
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponInfo, setCouponInfo] = useState<{ kind: string; value: number; customer_name?: string | null } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [pollTimer, setPollTimer] = useState<ReturnType<typeof setInterval> | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [isSplitPayment, setIsSplitPayment] = useState(false);
  const [customerMobile, setCustomerMobile] = useState("");
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);
  const [storeType, setStoreType] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem("store");
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" ? parsed.type ?? null : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (storeType === "restaurant" || !storeId) return;
    storeApi.getById(storeId).then((s) => {
      if (s?.type) {
        setStoreType(s.type);
        try { localStorage.setItem("store", JSON.stringify(s)); } catch { /* ignore */ }
      }
    }).catch(() => { /* POS still works, restaurant extras stay hidden */ });
  }, [storeId, storeType]);
  const isRestaurant = storeType === "restaurant";
  const isCafe = storeType === "cafe";
  const isTeaShop = storeType === "tea_shop";
  const isQuickServe = isCafe || isTeaShop;
  const [serviceMethod, setServiceMethod] = useState<"dine_in" | "takeaway">("dine_in");
  const [tableNumber, setTableNumber] = useState("");
  // Print toggles saved per store by admin in Account > Printer.
  const [allowCaptainPrint, setAllowCaptainPrint] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("store");
      const parsed = raw ? JSON.parse(raw) : null;
      return !!parsed?.allow_captain_print;
    } catch {
      return false;
    }
  });
  const [askBeforePrint, setAskBeforePrint] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("store");
      const parsed = raw ? JSON.parse(raw) : null;
      return !!parsed?.ask_before_print;
    } catch {
      return false;
    }
  });
  const [showPrintAsk, setShowPrintAsk] = useState(false);
  const [printAskMode, setPrintAskMode] = useState<"local" | "relay">("relay");
  const [printAskOrderId, setPrintAskOrderId] = useState("");
  useEffect(() => {
    if (!storeId) return;
    storeApi.getById(storeId).then((s) => {
      setAllowCaptainPrint(!!s.allow_captain_print);
      setAskBeforePrint(!!s.ask_before_print);
      try { localStorage.setItem("store", JSON.stringify(s)); } catch { /* ignore */ }
      if (s.allow_captain_print) {
        const mode = getConnectionMode();
        if (mode === "serial" && isWebSerialSupported()) {
          reconnectSerial().catch(() => {});
        }
        if (mode === "bluetooth" && isWebBluetoothSupported()) {
          reconnectBluetooth().catch(() => {});
        }
      }
    }).catch(() => { /* POS still works, relay as now */ });
  }, [storeId]);
  const needsSheet = (item: MenuItem): boolean =>
    isRestaurant && ((item.variants?.length ?? 0) > 0 || (item.add_ons?.length ?? 0) > 0);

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
    if (!storeId || storeType === "restaurant") return;
    try {
      const list = await cafeApi.listOrders();
      setHeldOrders(list.filter((o: any) => o.status === "held"));
    } catch (err) {
      console.error("Failed to fetch held orders:", err);
    }
  }, [storeId, storeType]);

  const [partners, setPartners] = useState<{ id: string; name: string; phone: string; vehicle?: string | null; is_available: boolean }[]>([]);
  const [assignSel, setAssignSel] = useState<Record<string, string>>({});

  const fetchOpenOrders = useCallback(async () => {
    if (!storeId) return;
    try {
      const list = await orderApi.getToday(storeId);
      const isLive = (o: Order): boolean => {
        if (["cancelled", "rejected"].includes(o.status)) return false;
        if (o.payment_status === "unpaid") return true;
        // Paid app-delivery orders stay visible until delivered.
        if (o.restaurant_service?.method === "delivery" && !["delivered", "paid"].includes(o.status)) return true;
        // Scanner (paid) orders stay visible until served.
        return ["pending", "confirmed", "preparing", "ready"].includes(o.status);
      };
      const next = list.filter(isLive);
      setOpenOrders(next);
      // Notify once when a running order turns ready (not on first load).
      const prev = prevStatuses.current;
      if (primed.current) {
        for (const o of next) {
          if (o.status === "ready" && prev.get(o.order_id) !== "ready") {
            beep();
            toast.info(
              `${o.restaurant_service?.table_number ? `Table ${o.restaurant_service.table_number}` : o.order_id} ready — serve now`
            );
          }
        }
      }
      primed.current = true;
      prevStatuses.current = new Map(next.map((o) => [o.order_id, o.status]));
    } catch {
      // today-orders failing must not break the POS
    }
  }, [storeId]);

  const fetchPartners = useCallback(async () => {
    if (!storeId) return;
    try {
      setPartners(await deliveryApi.partners());
    } catch {
      // partner list failing must not break the POS
    }
  }, [storeId]);

  const handleAssign = async (orderId: string): Promise<void> => {
    const pid = assignSel[orderId];
    if (!pid) { toast.error("Select a rider first"); return; }
    setIsProcessing(true);
    try {
      await orderApi.assignDelivery(orderId, pid);
      toast.success(`Rider assigned to ${orderId}`);
      setAssignSel((p) => ({ ...p, [orderId]: "" }));
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to assign rider");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleHandover = async (orderId: string): Promise<void> => {
    setIsProcessing(true);
    try {
      const r = await orderApi.handoverDelivery(orderId);
      toast.success(`Handed over — OTP ${r.otp} (dev, tell customer)`);
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to hand over");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleStatusUpdate = async (orderId: string, status: "preparing" | "ready", prepMinutes?: number): Promise<void> => {
    setIsProcessing(true);
    try {
      await orderApi.updateStatus(orderId, { status, ...(prepMinutes !== undefined ? { prep_minutes: prepMinutes } : {}) });
      toast.success(
        status === "preparing"
          ? prepMinutes !== undefined ? `Order accepted — ready in ${prepMinutes} min` : "Order accepted"
          : "Order ready"
      );
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to update order");
    } finally {
      setIsProcessing(false);
    }
  };

  const openPrepAccept = (order: Order): void => {
    setPrepOrder(order);
    setPrepMins(order.prep_minutes ? String(order.prep_minutes) : "20");
  };

  const confirmPrepAccept = async (): Promise<void> => {
    if (!prepOrder) return;
    const mins = Number(prepMins);
    if (!Number.isInteger(mins) || mins < 5 || mins > 90) {
      toast.error("Enter minutes from 5 to 90");
      return;
    }
    const order = prepOrder;
    setPrepOrder(null);
    await handleStatusUpdate(order.order_id, "preparing", mins);
  };

  const handleReject = async (orderId: string): Promise<void> => {
    if (!window.confirm("Reject this order? Any paid amount will be recorded as refunded.")) return;
    setIsProcessing(true);
    try {
      await orderApi.rejectOrder(orderId);
      toast.success(`${orderId} rejected`);
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to reject order");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAddToRunningOrder = async (orderId: string): Promise<void> => {
    if (!orderId) { toast.error("Select a running order"); return; }
    if (cart.length === 0) { toast.error("Add items to the cart first"); return; }
    setIsProcessing(true);
    try {
      const result = await orderApi.addItems(orderId, cartToOrderLines(cart));
      toast.success(`Added to ${orderId} (KOT #${result.added_batch})`);
      setCart([]);
      sessionStorage.removeItem(`captain_cart_${localStorage.getItem("user_id") || "anon"}`);
      setAddTargetId("");
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to add items");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOrderMore = (order: Order): void => {
    setPayTarget(null);
    setAddTargetId(order.order_id);
  };

  const cartToOrderLines = (lines: CartItem[]) => lines.map((i) => ({
    item_id: i.item_id,
    item_name: i.item_name,
    item_price: i.item_price,
    quantity: i.quantity,
    row_total: i.item_price * i.quantity,
    ...(i.variant ? { variant: i.variant } : {}),
    ...(i.addons ? { addons: i.addons } : {}),
  }));

  const handleOrderNow = async (): Promise<void> => {
    if (cart.length === 0) { toast.error("Cart is empty"); return; }
    const table = tableNumber.trim();
    if (serviceMethod === "dine_in" && !table) { toast.error("Enter table number"); return; }
    if (serviceMethod === "dine_in") {
      const clash = openOrders.find(
        (o) => o.restaurant_service?.method === "dine_in" && (o.restaurant_service?.table_number ?? "") === table
      );
      if (clash) {
        toast.error(`Table ${table} already has running order ${clash.order_id} — resume it below`);
        setAddTargetId(clash.order_id);
        return;
      }
    }
    setIsProcessing(true);
    try {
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
        items: cartToOrderLines(cart),
        order_total: baseBill,
        payment_method: "cash",
        order_type: isCaptain ? "captain_pos" : "pos",
        status: "pending",
        payment_status: "unpaid",
        restaurant_service: serviceMethod === "dine_in"
          ? { method: "dine_in", table_number: table }
          : { method: "takeaway" },
      });
      toast.success(`Order ${order.order_id} sent to kitchen`);
      setCart([]);
      sessionStorage.removeItem(`captain_cart_${localStorage.getItem("user_id") || "anon"}`);
      setAddTargetId("");
      setTableNumber("");
      setCustomerMobile("");
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to place order");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCollectRunningBill = async (): Promise<void> => {
    if (!payTarget) return;
    const base = payTarget.order_total;
    const feeBase = round2(payTarget.delivery_fee ?? 0);

    const waived = freeDelivery && feeBase > 0 ? feeBase : 0;
    const disc = Math.min(Math.max(0, parseFloat(discountInput) || 0), Math.max(0, round2(base - waived)));
    const mealOff = couponInfo?.kind === "meal" ? Math.min(couponInfo.value, Math.max(0, round2(base - waived - disc))) : 0;
    const total = round2(Math.max(0, base - waived - disc - mealOff));
    const freeFlag = freeDelivery && feeBase > 0;
    const collectOrderId = payTarget.order_id;
    const amt = parseFloat(amountCollected);
    if (isSplitPayment) {
      const cashAmt = parseFloat(amountCollected);
      if (isNaN(cashAmt) || cashAmt <= 0 || cashAmt > total) { toast.error("Enter a valid cash amount"); return; }
    } else if (paymentMethod === "cash" && (isNaN(amt) || amt < total)) {
      toast.error("Enter a valid amount collected");
      return;
    }
    // Captain print ON = this device prints direct on its paired printer.
    // OFF = relay: admin boss prints on counter. Ask toggle shows styled
    // modal (no bill preview). Yes click is a fresh gesture for browser print.
    let printFrame: HTMLIFrameElement | null = null;
    if (allowCaptainPrint && !askBeforePrint) {
      try {
        printFrame = preparePrintFrame();
      } catch {
        printFrame = null;
      }
    }
    setIsProcessing(true);
    try {
      const payload = isSplitPayment
        ? {
            amount_collected: total,
            cash_amount: parseFloat(amountCollected),
            upi_amount: round2(total - parseFloat(amountCollected || "0")),
            is_split_payment: true,
            discount_amount: disc,
            free_delivery_by_store: freeFlag,
            coupon_code: couponCode || undefined,
          }
        : paymentMethod === "upi"
          ? { amount_collected: total, payment_method: "upi", discount_amount: disc, free_delivery_by_store: freeFlag, coupon_code: couponCode || undefined }
          : { amount_collected: amt, payment_method: "cash", discount_amount: disc, free_delivery_by_store: freeFlag, coupon_code: couponCode || undefined };
      const result = await orderApi.collectPayment(collectOrderId, payload);
      const detail = await orderApi.getAdminOrderDetail(storeId, collectOrderId);
      setFullBillDetail(detail);
      setCashBill(result);
      if (askBeforePrint) {
        discardPrintFrame(printFrame);
        printFrame = null;
        setPrintAskMode(allowCaptainPrint ? "local" : "relay");
        setPrintAskOrderId(collectOrderId);
        setShowPrintAsk(true);
      } else if (allowCaptainPrint) {
        const receiptData = buildReceiptFromOrder(detail, chargeConfig);
        if (receiptData) {
          const html = buildHtmlReceipt(receiptData);
          const esc = buildEscPosReceipt(receiptData);
          try {
            if (printFrame && getConnectionMode() === "browser") {
              printHtmlIntoFrame(printFrame, html);
              printFrame = null;
            } else {
              discardPrintFrame(printFrame);
              printFrame = null;
              await printReceipt(esc, html);
            }
            orderApi.markPrinted(collectOrderId).catch(() => {});
          } catch (err: unknown) {
            discardPrintFrame(printFrame);
            printFrame = null;
            toast.error(err instanceof Error ? err.message : "Printing failed");
          }
        } else {
          discardPrintFrame(printFrame);
          printFrame = null;
        }
      } else {
        toast.success(`Payment done - printing on counter`);
      }
      setPanel("cash-bill-receipt");
      setPayTarget(null);
      setAddTargetId("");
      setAmountCollected("");
      setDiscountInput("");
      setFreeDelivery(false);
      setCouponInput(""); setCouponCode(""); setCouponInfo(null); setCouponError("");
     
      setPaymentMethod("cash");
      setIsSplitPayment(false);
      fetchOpenOrders();
    } catch (e: unknown) {
      discardPrintFrame(printFrame);
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to collect payment");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMarkServed = async (orderId: string): Promise<void> => {
    setIsProcessing(true);
    try {
      await orderApi.updateStatus(orderId, { status: "delivered" });
      toast.success(`${orderId} served — Collect or Order More`);
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to mark served");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCollected = async (order: Order): Promise<void> => {
    setIsProcessing(true);
    try {
      const total = round2(order.order_total);
      await orderApi.collectPayment(order.order_id, {
        amount_collected: total,
        cash_amount: total,
        payment_method: "cash",
      });
      toast.success(`${order.order_id} cash collected`);
      fetchOpenOrders();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Failed to collect");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrintAskYes = async (): Promise<void> => {
    const orderIdToPrint = printAskOrderId;
    const mode = printAskMode;
    setShowPrintAsk(false);
    if (!orderIdToPrint) return;
    if (mode === "relay") {
      toast.success(`Payment done - printing on counter`);
      return;
    }
    // Local: Yes click is a fresh gesture, safe for browser dialog.
    // No bill preview inside modal, only this question.
    let frame: HTMLIFrameElement | null = null;
    try {
      frame = preparePrintFrame();
    } catch {
      frame = null;
    }
    try {
      const detail = fullBillDetail?.order_id === orderIdToPrint
        ? fullBillDetail
        : await orderApi.getAdminOrderDetail(storeId, orderIdToPrint);
      if (detail && detail.order_id !== fullBillDetail?.order_id) setFullBillDetail(detail);
      const receiptData = buildReceiptFromOrder(detail ?? fullBillDetail, chargeConfig);
      if (!receiptData) {
        discardPrintFrame(frame);
        return;
      }
      const html = buildHtmlReceipt(receiptData);
      const esc = buildEscPosReceipt(receiptData);
      if (frame && getConnectionMode() === "browser") {
        printHtmlIntoFrame(frame, html);
      } else {
        discardPrintFrame(frame);
        frame = null;
        await printReceipt(esc, html);
      }
      orderApi.markPrinted(orderIdToPrint).catch(() => {});
    } catch (err: unknown) {
      discardPrintFrame(frame);
      toast.error(err instanceof Error ? err.message : "Printing failed");
    }
  };

  const handlePrintAskNo = (): void => {
    const orderIdToPrint = printAskOrderId;
    setShowPrintAsk(false);
    if (orderIdToPrint) {
      orderApi.markPrinted(orderIdToPrint).catch(() => {});
    }
    toast.success(`Payment done - print skipped`);
  };

  useEffect(() => {
    fetchHeldOrders();
    fetchOpenOrders();
    fetchPartners();
    const interval = setInterval(() => {
      fetchHeldOrders();
      fetchOpenOrders();
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchHeldOrders, fetchOpenOrders, fetchPartners]);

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
  // Base bill before store offers. Order creation uses this. Payment uses
  // finalBill below (base - discount - waived fee). Backend recomputes.
  const baseBill = payTarget ? payTarget.order_total : charges.total;
  const discountEntered = Math.max(0, parseFloat(discountInput) || 0);
  const waivableFee = payTarget ? round2(payTarget.delivery_fee ?? 0) : 0;

  const feeWaived = freeDelivery && waivableFee > 0 ? waivableFee : 0;
  const discountCapped = Math.min(discountEntered, Math.max(0, round2(baseBill - feeWaived)));
  const couponMealOff = couponInfo?.kind === "meal"
    ? Math.min(couponInfo.value, Math.max(0, round2(baseBill - feeWaived - discountCapped)))
    : 0;
  const billTotal = round2(Math.max(0, baseBill - feeWaived - discountCapped - couponMealOff));
  const summaryGst = payTarget
    ? {
        amount: round2(payTarget.gst_amount ?? 0),
        percent: payTarget.gst_percent ?? 0,
        inclusive: !!payTarget.gst_inclusive,
        exempt: !!payTarget.gst_exempt,
        cgst: round2(payTarget.cgst_amount ?? (payTarget.gst_amount ?? 0) / 2),
        sgst: round2(
          payTarget.sgst_amount ??
            (payTarget.gst_amount ?? 0) - (payTarget.cgst_amount ?? (payTarget.gst_amount ?? 0) / 2)
        ),
      }
    : {
        amount: charges.gstAmount,
        percent: charges.gstPercent,
        inclusive: charges.gstInclusive,
        exempt: charges.gstExempt,
        cgst: charges.cgstAmount,
        sgst: charges.sgstAmount,
      };

  const handleCouponCheck = async (): Promise<void> => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponCode("");
      setCouponInfo(null);
      setCouponError("");
      return;
    }
    setCouponChecking(true);
    setCouponError("");
    try {
      const info = await orderApi.validateCoupon(code);
      if (info.kind !== "meal") {
        setCouponCode("");
        setCouponInfo(null);
        setCouponError("Delivery coupons work only in app orders");
        return;
      }
      setCouponCode(info.code);
      setCouponInfo(info);
    } catch (e: unknown) {
      setCouponCode("");
      setCouponInfo(null);
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Invalid coupon";
      setCouponError(msg);
    } finally {
      setCouponChecking(false);
    }
  };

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
      setCart((prev) => prev.filter((c) => (c.cart_key ?? c.item_id) !== itemId));
    } else {
      setCart((prev) => prev.map((c) => (c.cart_key ?? c.item_id) === itemId ? { ...c, quantity: qty } : c));
    }
  }, []);

  const addCustomizedToCart = useCallback((item: MenuItem, variantName: string | undefined, variantPrice: number | undefined, addons: MenuItemAddOn[], quantity: number): void => {
    const unitPrice = (variantPrice ?? item.price) + addons.reduce((s, a) => s + a.price, 0);
    const cartKey = [item._id, variantName ?? "", addons.map((a) => a.name).join("+")].join("|");
    setCart((prev) => {
      const existing = prev.find((c) => (c.cart_key ?? c.item_id) === cartKey);
      if (existing) {
        return prev.map((c) => (c.cart_key ?? c.item_id) === cartKey ? { ...c, quantity: c.quantity + quantity } : c);
      }
      return [...prev, {
        item_id: item._id,
        item_name: item.name,
        item_price: unitPrice,
        quantity,
        cart_key: cartKey,
        variant: variantName,
        addons: addons.length > 0 ? addons : undefined,
      }];
    });
  }, []);

  // QR paid ping path: order already paid server-side. Receipt only.
  const finishAfterQr = async (orderIdDone: string, printFrame: HTMLIFrameElement | null): Promise<void> => {
    setQrPay(null);
    setIsProcessing(true);
    try {
      const detail = await orderApi.getAdminOrderDetail(storeId, orderIdDone);
      setFullBillDetail(detail);
      if (askBeforePrint) {
        discardPrintFrame(printFrame);
        setPrintAskMode(allowCaptainPrint ? "local" : "relay");
        setPrintAskOrderId(orderIdDone);
        setShowPrintAsk(true);
      } else if (allowCaptainPrint) {
        const receiptData = buildReceiptFromOrder(detail, chargeConfig);
        if (receiptData) {
          const html = buildHtmlReceipt(receiptData);
          const esc = buildEscPosReceipt(receiptData);
          try {
            if (printFrame && getConnectionMode() === "browser") {
              printHtmlIntoFrame(printFrame, html);
            } else {
              discardPrintFrame(printFrame);
              await printReceipt(esc, html);
            }
            orderApi.markPrinted(orderIdDone).catch(() => {});
          } catch (err: unknown) {
            discardPrintFrame(printFrame);
            toast.error(err instanceof Error ? err.message : "Printing failed");
          }
        } else {
          discardPrintFrame(printFrame);
        }
      } else {
        discardPrintFrame(printFrame);
        toast.success(`Payment done - printing on counter`);
      }
      setPanel("cash-bill-receipt");
      fetchHeldOrders();
      setCart([]);
      sessionStorage.removeItem(`captain_cart_${localStorage.getItem("user_id") || "anon"}`);
      setOrderId(null);
      setOrderDetail(null);
      setAmountCollected("");
      setDiscountInput("");
      setFreeDelivery(false);
      setCouponInput(""); setCouponCode(""); setCouponInfo(null); setCouponError("");
      setCustomerMobile("");
      setPaymentMethod("cash");
      setIsSplitPayment(false);
    } catch (e: unknown) {
      discardPrintFrame(printFrame);
      const msg = (e as any)?.response?.data?.detail || "Failed to load paid order";
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmPayment = async (): Promise<void> => {
    if (cart.length === 0) { toast.error("Cart is empty"); return; }
    const amt = parseFloat(amountCollected);
    if (paymentMethod === "cash" && (isNaN(amt) || amt < billTotal)) {
      toast.error("Enter a valid amount collected");
      return;
    }
    const finalAmount = isSplitPayment
      ? parseFloat(amountCollected) + Math.max(0, round2(billTotal - parseFloat(amountCollected || "0")))
      : (paymentMethod === "upi" ? billTotal : amt);
    // Captain print ON = this device prints direct. OFF = relay to admin boss.
    // Ask shows styled modal after Paid (no bill preview inside).
    let printFrame: HTMLIFrameElement | null = null;
    if (allowCaptainPrint && !askBeforePrint) {
      try {
        printFrame = preparePrintFrame();
      } catch {
        printFrame = null;
      }
    }
    setIsProcessing(true);
    try {
      let activeOrderId = orderId;
      if (activeOrderId) {
        // Resume only held orders. Paid/pending go straight to collect,
        // which validates itself. Stops the false "Cannot resume" block.
        try {
          const current = await orderApi.getAdminOrderDetail(storeId, activeOrderId);
          if (current?.status === "held") {
            await cafeApi.resume(activeOrderId);
          }
        } catch {
          // Collect below validates and reports the real problem.
        }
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
          order_total: baseBill,
          payment_method: isSplitPayment ? "split" : (paymentMethod === "upi" ? "upi" : "cash"),
          order_type: isCaptain ? "captain_pos" : "pos",
          status: "pending",
          payment_status: "unpaid",
          restaurant_service: isCafe ? { method: serviceMethod } : { method: "takeaway" }
        });
        activeOrderId = order.order_id;
        setOrderId(activeOrderId);
      }

      // Auto-QR: full-UPI bills get a live QR. Paid ping finishes it.
      // Cash + split stay manual, exactly as today.
      if (paymentMethod === "upi" && !isSplitPayment && autoQr) {
        try {
          const pay = await tspApi.pay({ kind: "pos", ref_id: activeOrderId, store_id: storeId });
          setIsProcessing(false);
          setQrPay({ url: pay.redirect_url, ref: pay.ref, pgOrderId: pay.pg_order_id || "", amount: billTotal, orderId: activeOrderId, printFrame });
          return;
        } catch (e: unknown) {
          const detail = (e as any)?.response?.data?.detail as string | undefined;
          if (detail === "Already paid") {
            // Paid elsewhere (mocked on another screen). Receipt straight.
            setIsProcessing(false);
            await finishAfterQr(activeOrderId, printFrame);
            return;
          }
          discardPrintFrame(printFrame);
          printFrame = null;
          toast.error(detail || "QR failed, pay manually");
          setIsProcessing(false);
          return;
        }
      }

      const splitOptions = isSplitPayment
        ? {
            cash_amount: parseFloat(amountCollected),
            upi_amount: Math.max(0, round2(billTotal - parseFloat(amountCollected))),
            is_split_payment: true,
            discount_amount: discountCapped,
            free_delivery_by_store: false,
            coupon_code: couponCode || undefined,
          }
        : (paymentMethod === "upi"
          ? { is_split_payment: false, discount_amount: discountCapped, free_delivery_by_store: false, coupon_code: couponCode || undefined }
          : { is_split_payment: false, discount_amount: discountCapped, free_delivery_by_store: false, coupon_code: couponCode || undefined });
      const result = await cafeApi.collectPayment(activeOrderId, finalAmount, splitOptions);
      const detail = await orderApi.getAdminOrderDetail(storeId, activeOrderId);
      setFullBillDetail(detail);
      setCashBill(result);
      if (askBeforePrint) {
        discardPrintFrame(printFrame);
        printFrame = null;
        setPrintAskMode(allowCaptainPrint ? "local" : "relay");
        setPrintAskOrderId(activeOrderId);
        setShowPrintAsk(true);
      } else if (allowCaptainPrint) {
        const receiptData = buildReceiptFromOrder(detail, chargeConfig);
        if (receiptData) {
          const html = buildHtmlReceipt(receiptData);
          const esc = buildEscPosReceipt(receiptData);
          try {
            if (printFrame && getConnectionMode() === "browser") {
              printHtmlIntoFrame(printFrame, html);
              printFrame = null;
            } else {
              discardPrintFrame(printFrame);
              printFrame = null;
              await printReceipt(esc, html);
            }
            orderApi.markPrinted(activeOrderId).catch(() => {});
          } catch (err: unknown) {
            discardPrintFrame(printFrame);
            printFrame = null;
            toast.error(err instanceof Error ? err.message : "Printing failed");
          }
        } else {
          discardPrintFrame(printFrame);
          printFrame = null;
        }
      } else {
        toast.success(`Payment done - printing on counter`);
      }
      setPanel("cash-bill-receipt");
      fetchHeldOrders();
      setCart([]);
      sessionStorage.removeItem(`captain_cart_${localStorage.getItem("user_id") || "anon"}`);
      setOrderId(null);
      setOrderDetail(null);
      setAmountCollected("");
      setDiscountInput("");
      setFreeDelivery(false);
      setCouponInput(""); setCouponCode(""); setCouponInfo(null); setCouponError("");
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
          order_total: baseBill,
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
          order.items.map((it: any) => {
            const addonNames: string[] = (it.addons ?? []).map((a: any) => a.name);
            return {
              item_id: it.item_id,
              item_name: it.item_name,
              item_price: it.item_price,
              quantity: it.quantity,
              cart_key: [it.item_id, it.variant ?? "", addonNames.join("+")].join("|"),
              ...(it.variant ? { variant: it.variant } : {}),
              ...(it.addons ? { addons: it.addons } : {}),
            };
          })
        );
      }
      setPanel("list");
      toast.success("Order resumed — cart replaced with held items");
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
    setDiscountInput("");
    setFreeDelivery(false);
    setCouponInput(""); setCouponCode(""); setCouponInfo(null); setCouponError("");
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
                  const customizable = needsSheet(item);
                  const lowest = item.variants && item.variants.length > 0
                    ? Math.min(...item.variants.map((v) => v.price))
                    : item.price;
                  return (
                    <div
                      key={item._id}
                      onClick={() => (customizable ? setCustomizing(item) : addToCart(item))}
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
                      <p className="text-xs text-subtle flex items-center gap-1.5">
                        {(item as any).categoryName}
                        {item.is_combo && (
                          <span className="px-1.5 py-px text-[10px] font-semibold rounded-full bg-coral/10 text-coral">Combo</span>
                        )}
                      </p>
                      <p className="text-sm font-semibold text-heading mt-2">{customizable ? `Starting ${formatCurrency(lowest)}` : formatCurrency(item.price)}</p>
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
              {payTarget && (
                <div className="mb-3 p-2.5 rounded-lg border border-green-300 bg-green-50">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-green-800">
                      Collecting: {payTarget.order_id}{payTarget.restaurant_service?.table_number ? ` · Table ${payTarget.restaurant_service.table_number}` : ""} · {formatCurrency(payTarget.order_total)}
                    </p>
                    <button onClick={() => { setPayTarget(null); setAmountCollected(""); setCouponInput(""); setCouponCode(""); setCouponInfo(null); setCouponError(""); }} className="p-1 text-green-700 hover:text-green-900" aria-label="Exit bill mode">
                      <X size={14} />
                    </button>
                  </div>
                </div>
              )}
              {isRestaurant && openOrders.length > 0 && !targetOrder && (
                <div className="mb-3 p-2.5 rounded-lg border border-card-border bg-muted-bg/60">
                  <p className="text-xs font-medium text-heading mb-1.5">Running order (tap below to resume)</p>
                  <p className="text-xs text-subtle">{addTargetId ? `Selected: ${addTargetId}` : "No order selected"}</p>
                </div>
              )}
              {targetOrder && (() => {
                const batches = targetOrder.items.map((i) => i.added_batch ?? 1);
                const maxBatch = batches.length > 0 ? Math.max(...batches) : 1;
                return (
                  <div className="mb-3 p-2.5 rounded-lg border border-card-border">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-xs font-semibold text-heading">
                        {targetOrder.restaurant_service?.table_number ? `Table ${targetOrder.restaurant_service.table_number}` : targetOrder.order_id} · {formatCurrency(targetOrder.order_total)}
                      </p>
                      <button onClick={() => setAddTargetId("")} className="p-0.5 text-subtle hover:text-heading" aria-label="Deselect order">
                        <X size={14} />
                      </button>
                    </div>
                    {(targetOrder.restaurant_service?.method || targetOrder.customer_phone) && (
                      <p className="text-[11px] text-subtle mb-1.5">
                        {targetOrder.restaurant_service?.method === "dine_in" ? "Dine-in" : targetOrder.restaurant_service?.method === "takeaway" ? "Takeaway" : targetOrder.restaurant_service?.method}
                        {targetOrder.customer_phone ? ` · ${targetOrder.customer_phone}` : ""}
                      </p>
                    )}
                    <div className="space-y-1.5">
                      {targetOrder.items.map((line, idx) => {
                        const batch = line.added_batch ?? 1;
                        const servedLine = targetOrder.status === "delivered" || batch < maxBatch;
                        return (
                          <div key={`${line.item_id}-${idx}`} className="flex items-center justify-between gap-2 py-1 border-b border-card-border/50 last:border-0">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-heading truncate">{line.item_name} × {line.quantity}</p>
                              {(line.variant || (line.addons?.length ?? 0) > 0) && (
                                <p className="text-[11px] text-subtle truncate">
                                  {[line.variant, (line.addons ?? []).map((a) => a.name).join(", ")].filter(Boolean).join(" · ")}
                                </p>
                              )}
                            </div>
                            <span className={`shrink-0 px-1.5 py-px text-[10px] font-semibold rounded-full ${servedLine ? "bg-gray-200 text-gray-600" : "bg-coral/10 text-coral"}`}>
                              {servedLine ? "Served" : `${runningLineTag(targetOrder.status)}${maxBatch > 1 ? ` #${batch}` : ""}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
              {cart.length === 0 ? (
                payTarget ? null : (
                  <p className="text-sm text-subtle text-center py-4">Add items to create an order</p>
                )
              ) : (
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div key={item.cart_key ?? item.item_id} className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-heading font-medium truncate">{item.item_name}</p>
                        {(item.variant || (item.addons?.length ?? 0) > 0) && (
                          <p className="text-xs text-subtle truncate">
                            {[item.variant, (item.addons ?? []).map((a) => a.name).join(", ")].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        <p className="text-xs text-subtle">{formatCurrency(item.item_price)} each</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          <button onClick={() => updateQuantity(item.cart_key ?? item.item_id, item.quantity - 1)} className="w-6 h-6 flex items-center justify-center rounded bg-gray-100 hover:bg-gray-200 transition-colors"><Minus size={12} /></button>
                          <span className="text-xs font-medium w-5 text-center">{item.quantity}</span>
                          <button onClick={() => updateQuantity(item.cart_key ?? item.item_id, item.quantity + 1)} className="w-6 h-6 flex items-center justify-center rounded bg-heading text-white hover:opacity-90 transition-colors"><Plus size={12} /></button>
                        </div>
                        <span className="text-sm font-medium w-16 text-right">{formatCurrency(item.item_price * item.quantity)}</span>
                        <button onClick={() => updateQuantity(item.cart_key ?? item.item_id, 0)} className="text-danger hover:bg-red-50 rounded p-0.5"><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {(cart.length > 0 || payTarget) && (
                <div className="mt-4 space-y-4">
                  {(isRestaurant || isCafe) && !payTarget && !targetOrder && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setServiceMethod("dine_in")}
                          className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${serviceMethod === "dine_in" ? "bg-heading text-white" : "bg-gray-100 text-heading hover:bg-gray-200"}`}
                        >
                          Dine-in
                        </button>
                        <button
                          type="button"
                          onClick={() => setServiceMethod("takeaway")}
                          className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${serviceMethod === "takeaway" ? "bg-heading text-white" : "bg-gray-100 text-heading hover:bg-gray-200"}`}
                        >
                          Takeaway
                        </button>
                      </div>
                      {isRestaurant && serviceMethod === "dine_in" && (
                        <div className="space-y-1.5">
                          <label className="block text-sm font-medium text-heading">
                            Table Number *
                          </label>
                          <input
                            type="text"
                            value={tableNumber}
                            onChange={(e) => setTableNumber(e.target.value)}
                            placeholder="e.g. 4"
                            className="w-full px-3 py-2 text-sm border border-card-border rounded-lg"
                          />
                        </div>
                      )}
                    </div>
                  )}
                  {!isTeaShop && !payTarget && !targetOrder && (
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
                  )}
                  <div className="space-y-1.5">
                    {targetOrder && (
                      <div className="flex justify-between text-sm">
                        <span className="text-subtle">Running bill</span>
                        <span className="font-medium text-heading">{formatCurrency(targetOrder.order_total)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm">
                      <span className="text-subtle">{targetOrder ? "New items" : "Subtotal"}</span>
                      <span className="font-medium text-heading">
                        {formatCurrency(charges.gstInclusive ? charges.subtotal - charges.gstAmount : charges.subtotal)}
                      </span>
                    </div>
                    {summaryGst.amount > 0 && (
                      <>
                        <div className="flex justify-between text-sm">
                          <span className="text-subtle">{summaryGst.inclusive ? "Incl. CGST" : "CGST"} ({summaryGst.percent / 2}%)</span>
                          <span className="font-medium text-heading">{formatCurrency(summaryGst.cgst)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-subtle">{summaryGst.inclusive ? "Incl. SGST" : "SGST"} ({summaryGst.percent / 2}%)</span>
                          <span className="font-medium text-heading">{formatCurrency(summaryGst.sgst)}</span>
                        </div>
                      </>
                    )}
                    {summaryGst.exempt && (
                      <div className="flex justify-between text-sm">
                        <span className="text-subtle">GST</span>
                        <span className="font-medium text-heading">Exempt</span>
                      </div>
                    )}
                    {(!isRestaurant || payTarget) && !isTeaShop && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-sm text-subtle">Discount (Rs)</label>
                          <input
                            type="number"
                            value={discountInput}
                            onChange={(e) => setDiscountInput(e.target.value)}
                            placeholder="0"
                            min="0"
                            className="w-28 px-3 py-1.5 text-sm border border-card-border rounded-lg text-right"
                          />
                        </div>
                        {waivableFee > 0 && (
                          <label className="flex items-center justify-between gap-2 cursor-pointer">
                            <span className="text-sm text-subtle">Free delivery (store bears {formatCurrency(waivableFee)})</span>
                            <div
                              onClick={() => setFreeDelivery((v) => !v)}
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${freeDelivery ? "bg-coral" : "bg-gray-300"}`}
                            >
                              <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform ${freeDelivery ? "translate-x-4" : "translate-x-0.5"}`} />
                            </div>
                          </label>
                        )}
                        <div className="space-y-1">
                          {(!storeType || storeType === "restaurant" || storeType === "cafe") ? (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-sm text-subtle">Food coupon code</label>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    value={couponInput}
                                    onChange={(e) => {
                                      setCouponInput(e.target.value.toUpperCase());
                                      setCouponCode("");
                                      setCouponInfo(null);
                                      setCouponError("");
                                    }}
                                    placeholder="SZ-XXXX"
                                    className="w-28 px-3 py-1.5 text-sm border border-card-border rounded-lg text-right uppercase"
                                  />
                                  <button
                                    type="button"
                                    onClick={handleCouponCheck}
                                    disabled={couponChecking || !couponInput.trim()}
                                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-heading text-white hover:opacity-90 disabled:opacity-50"
                                  >
                                    {couponChecking ? "..." : "Check"}
                                  </button>
                                </div>
                              </div>
                              {couponError && <p className="text-xs text-red-600 text-right">{couponError}</p>}
                              {couponInfo && (
                                <p className="text-xs text-green-700 text-right">
                                  {`Rs.${couponInfo.value} off · ${couponInfo.customer_name || "winner"}`}
                                </p>
                              )}
                            </>
                          ) : null}
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between pt-1.5 border-t border-card-border">
                      <span className="font-semibold text-heading">Total</span>
                      <span className="text-lg font-bold text-heading">{formatCurrency(billTotal)}</span>
                    </div>
                  </div>

                  {(!isRestaurant || payTarget) && (
                  <>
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
                        if (!isNaN(amt) && amt >= billTotal) {
                          return (
                            <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                              <p className="text-sm text-green-700">Balance to return: <strong>{formatCurrency(amt - billTotal)}</strong></p>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  )}

                  {paymentMethod === "upi" && !isSplitPayment && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-sm text-blue-700">Collect <strong>{formatCurrency(billTotal)}</strong> via UPI QR</p>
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
                        const upiAmt = Math.max(0, round2(billTotal - cashAmt));
                        if (cashAmt > 0 && cashAmt < billTotal) {
                          return (
                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                              <p className="text-sm text-blue-700">UPI Amount: <strong>{formatCurrency(upiAmt)}</strong></p>
                              <p className="text-xs text-blue-600 mt-1">Total: {formatCurrency(cashAmt + upiAmt)}</p>
                            </div>
                          );
                        }
                        if (cashAmt > 0 && Math.abs(cashAmt + upiAmt - billTotal) < 0.01) {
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

                  <button
                    onClick={payTarget ? handleCollectRunningBill : handleConfirmPayment}
                    disabled={isProcessing || (() => {
                      if (isSplitPayment) {
                        const cashAmt = parseFloat(amountCollected);
                        if (isNaN(cashAmt) || cashAmt <= 0 || cashAmt > billTotal) return true;
                        const upiAmt = billTotal - cashAmt;
                        if (upiAmt < 0) return true;
                        return false;
                      }
                      return paymentMethod === "cash" && (parseFloat(amountCollected) < billTotal || !amountCollected);
                    })()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {isProcessing && <Loader2 size={16} className="animate-spin" />}
                    {payTarget ? `Collect ${formatCurrency(billTotal)}` : "Confirm Payment"}
                  </button>
                  </>
                  )}
                  {isCaptain && !payTarget && HOLD_ENABLED && (
                    <button
                      onClick={handleHold}
                      disabled={isProcessing}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-yellow-700 border border-yellow-400 rounded-lg hover:bg-yellow-50 disabled:opacity-50 transition-colors text-sm font-medium"
                    >
                      <Pause size={14} /> Hold Order
                    </button>
                  )}
                  {isRestaurant && !payTarget && targetOrder && cart.length > 0 && (
                    <button
                      onClick={() => handleAddToRunningOrder(targetOrder.order_id)}
                      disabled={isProcessing}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
                    >
                      {isProcessing && <Loader2 size={16} className="animate-spin" />}
                      Send New Items to Kitchen
                    </button>
                  )}
                  {isRestaurant && (serviceMethod === "dine_in" || serviceMethod === "takeaway") && !payTarget && !targetOrder && (
                    <button
                      onClick={handleOrderNow}
                      disabled={isProcessing}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
                    >
                      {isProcessing && <Loader2 size={16} className="animate-spin" />}
                      Order Now — Send to Kitchen
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {panel === "list" && (isRestaurant || isCafe || isTeaShop) && openOrders.length > 0 && (
        <div className="mt-4 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-heading">Running Orders</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {openOrders.map((o) => {
              const selected = addTargetId === o.order_id;
              const served = o.status === "delivered" && o.payment_status === "unpaid";
              const cooking = o.status === "ready";
              const held = o.status === "held";
              const badge = o.status === "pending" ? "bg-yellow-100 text-yellow-800"
                : o.status === "preparing" ? "bg-purple-100 text-purple-800"
                : o.status === "ready" ? "bg-green-100 text-green-800"
                : o.status === "held" ? "bg-yellow-100 text-yellow-800"
                : "bg-gray-100 text-gray-700";
              return (
                <div
                  key={o.order_id}
                  className={`p-3 bg-white border rounded-lg text-left ${selected ? "border-coral ring-1 ring-coral/40" : "border-card-border"}`}
                >
                  <p className="text-sm font-semibold text-heading">
                    {o.restaurant_service?.table_number ? `Table ${o.restaurant_service.table_number}` : `#${o.order_id.toUpperCase()}`}
                  </p>
                  <p className="text-xs text-subtle">{o.order_id} · {formatCurrency(o.order_total)}</p>
                  <span className={`inline-block mt-1 px-2 py-px text-[11px] font-medium rounded-full capitalize ${badge}`}>{o.status}</span>
                  {isQuickServe && (o.items ?? []).length > 0 && (
                    <div className="mt-1.5 space-y-0.5 border-t border-card-border pt-1.5">
                      {(o.items ?? []).map((item, idx) => (
                        <p key={idx} className="text-xs font-medium text-heading">
                          <span className={(item.status ?? "active") === "rejected" ? "line-through text-subtle" : ""}>
                            {item.item_name}{item.variant ? ` (${item.variant})` : ""} x{item.quantity}
                          </span>
                          {(item.status ?? "active") === "rejected" && (
                            <span className="ml-1.5 px-1.5 py-px text-[10px] font-semibold rounded-full bg-red-50 text-red-700">
                              Rejected
                            </span>
                          )}
                        </p>
                      ))}
                    </div>
                  )}
                  {(o.restaurant_service?.method === "delivery") && (
                    <div className="mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                      <p className="text-[11px] text-subtle truncate">
                        {o.restaurant_service?.location?.address || "Delivery"} · {o.customer_phone || "no phone"}
                      </p>
                      {isQuickServe && (o.status === "pending" || o.status === "confirmed") && (
                        <button
                          onClick={(e) => { e.stopPropagation(); openPrepAccept(o); }}
                          disabled={isProcessing}
                          className="w-full px-2 py-1.5 text-xs font-semibold rounded-lg bg-heading text-white hover:opacity-90 disabled:opacity-50"
                        >
                          Accept Order
                        </button>
                      )}
                      {isQuickServe && o.status === "preparing" && (
                        <button
                          onClick={(e) => { e.stopPropagation(); void handleStatusUpdate(o.order_id, "ready"); }}
                          disabled={isProcessing}
                          className="w-full px-2 py-1.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          Mark Ready
                        </button>
                      )}
                      {isQuickServe && ["pending", "confirmed", "preparing", "ready"].includes(o.status) && (
                        <button
                          onClick={(e) => { e.stopPropagation(); void handleReject(o.order_id); }}
                          disabled={isProcessing}
                          className="w-full px-2 py-1.5 text-xs font-semibold rounded-lg border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Reject Order
                        </button>
                      )}
                      {!o.delivery_partner_id ? (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-subtle">No auto rider found — pick manually.</p>
                          <div className="flex gap-1.5">
                            <select
                              value={assignSel[o.order_id] ?? ""}
                              onChange={(e) => setAssignSel((p) => ({ ...p, [o.order_id]: e.target.value }))}
                              className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-card-border rounded-lg bg-white"
                            >
                              <option value="">Rider…</option>
                              {partners.map((p) => (
                                <option key={p.id} value={p.id}>{p.name}{p.is_available ? "" : " (off)"}</option>
                              ))}
                            </select>
                            <button
                              onClick={() => handleAssign(o.order_id)}
                              disabled={isProcessing}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-heading text-white hover:opacity-90 disabled:opacity-50 shrink-0"
                            >
                              Assign
                            </button>
                          </div>
                        </div>
                      ) : !o.delivery_accepted ? (
                        <p className="text-[11px] font-medium text-yellow-700">
                          Request sent to {partners.find((p) => p.id === o.delivery_partner_id)?.name ?? "rider"}, waiting for accept…
                        </p>
                      ) : (
                        <p className="text-[11px] font-medium text-heading">
                          Rider: {partners.find((p) => p.id === o.delivery_partner_id)?.name ?? "assigned"}
                        </p>
                      )}
                      {o.delivery_partner_id && !!o.delivery_accepted && o.status === "ready" && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={() => handleHandover(o.order_id)}
                          onKeyDown={(e) => { if (e.key === "Enter") handleHandover(o.order_id); }}
                          className="block text-center px-2 py-1.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700"
                        >
                          Hand Over
                        </span>
                      )}
                      {o.status === "handed_over" && (
                        <p className="text-[11px] font-medium text-green-700">Out for delivery</p>
                      )}
                    </div>
                  )}
                  {(cooking || (isQuickServe && ["pending", "confirmed", "preparing"].includes(o.status))) && o.restaurant_service?.method !== "delivery" && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => { e.stopPropagation(); handleMarkServed(o.order_id); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); handleMarkServed(o.order_id); } }}
                      className="block mt-2 text-center px-2 py-1.5 text-xs font-semibold rounded-lg bg-heading text-white hover:opacity-90"
                    >
                      Mark Served
                    </span>
                  )}
                  {served && o.order_type === "website" && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={() => void handleCollected(o)}
                      onKeyDown={(e) => { if (e.key === "Enter") void handleCollected(o); }}
                      className="block mt-2 text-center px-2 py-1.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700"
                    >
                      Collected {formatCurrency(o.order_total)}
                    </span>
                  )}
                  {served && o.order_type !== "website" && (
                    <span className="block mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={() => { setPayTarget(o); setAmountCollected(""); setDiscountInput(""); setFreeDelivery(false); setCouponInput(""); setCouponCode(""); setCouponInfo(null); setCouponError(""); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { setPayTarget(o); setAmountCollected(""); setDiscountInput(""); setFreeDelivery(false); setCouponInput(""); setCouponCode(""); setCouponInfo(null); setCouponError(""); } }}
                        className="block text-center px-2 py-1.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700"
                      >
                        Collect {formatCurrency(o.order_total)}
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOrderMore(o)}
                        onKeyDown={(e) => { if (e.key === "Enter") handleOrderMore(o); }}
                        className="block text-center px-2 py-1.5 text-xs font-semibold rounded-lg border border-coral/40 text-coral hover:bg-coral/10"
                      >
                        Order More
                      </span>
                    </span>
                  )}
                  {held && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={() => { setAddTargetId(o.order_id); handleResumeHeld(o.order_id); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { setAddTargetId(o.order_id); handleResumeHeld(o.order_id); } }}
                      className="block mt-2 text-center px-2 py-1.5 text-xs font-semibold rounded-lg bg-heading text-white hover:opacity-90"
                    >
                      Resume Order
                    </span>
                  )}
                </div>
              );
            })}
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
      <ItemDetailSheet
        item={customizing}
        isOpen={!!customizing}
        onClose={() => setCustomizing(null)}
        onAdd={(item, variantName, variantPrice, addons, quantity) =>
          addCustomizedToCart(item, variantName, variantPrice, addons, quantity)
        }
      />
      {prepOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPrepOrder(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-heading">Accept #{prepOrder.order_id.toUpperCase()}?</h3>
            <p className="mt-1 text-sm text-subtle">How many minutes to be ready?</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[15, 20, 25, 30, 35].map((m) => (
                <button
                  key={m}
                  onClick={() => setPrepMins(String(m))}
                  className={`px-3 py-1.5 text-sm font-semibold rounded-full border transition-colors ${
                    prepMins === String(m)
                      ? "bg-coral text-white border-coral"
                      : "border-card-border text-heading hover:bg-muted-bg"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="number"
                min={5}
                max={90}
                value={prepMins}
                onChange={(e) => setPrepMins(e.target.value)}
                className="w-full rounded-lg border border-card-border px-3 py-2 text-sm text-heading outline-none focus:border-coral"
                placeholder="Minutes (5-90)"
              />
              <span className="text-sm text-subtle">min</span>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setPrepOrder(null)}
                className="flex-1 px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmPrepAccept()}
                disabled={isProcessing}
                className="flex-1 px-4 py-2 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover transition-colors disabled:opacity-50"
              >
                {isProcessing ? "Accepting…" : "Accept"}
              </button>
            </div>
          </div>
        </div>
      )}
      {showPrintAsk && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-coral/10 flex items-center justify-center shrink-0">
                <Printer size={18} className="text-coral" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-heading">Print bill?</h3>
                <p className="text-xs text-subtle mt-0.5">Do you want to print the bill?</p>
              </div>
            </div>
            <div className="px-5 py-4 flex gap-2">
              <button
                onClick={handlePrintAskNo}
                className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors"
              >
                No
              </button>
              <button
                onClick={handlePrintAskYes}
                className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover transition-colors"
              >
                Yes, Print
              </button>
            </div>
          </div>
        </div>
      )}
      {qrPay && (
        <TspQrDialog
          redirectUrl={qrPay.url}
          payRef={qrPay.ref}
          pgOrderId={qrPay.pgOrderId}
          amount={qrPay.amount}
          orderLabel={qrPay.orderId}
          onPaid={() => finishAfterQr(qrPay.orderId, qrPay.printFrame)}
          onClose={() => { discardPrintFrame(qrPay.printFrame); setQrPay(null); setIsProcessing(false); }}
        />
      )}
    </div>
  );
};

export default CaptainPosPage;
