import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { storeApi, menuApi, orderApi, quoteApi, paymentApi, shopGuestApi } from "@/lib/api";
import type { ShopTableOrder } from "@/lib/api";
import { getTheatreService, setTheatreService } from "@/components/shop/theatreService";
import { getRestaurantService, setRestaurantService } from "@/components/shop/restaurantService";
import { computeCharges } from "@/lib/charges";
import type { Store, MenuItem, MenuItemAddOn, MenuCategory, CartItem, OrderSuccess, CartCharges, TheatreService, RestaurantSelection, DineInTab } from "@/types";

interface ShopData {
  store: Store | null;
  loading: boolean;
  storeError: boolean;
  storeIdentifier: string;
  categories: MenuCategory[];
  filteredItems: MenuItem[];
  selectedCategory: string | null;
  setSelectedCategory: (categoryId: string | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  cartTotal: number;
  cartCount: number;
  charges: CartCharges;
  theatreService: TheatreService | null;
  chooseTheatreService: (value: TheatreService) => void;
  restaurantService: RestaurantSelection | null;
  chooseRestaurantService: (value: RestaurantSelection) => void;
  getItemQuantity: (itemId: string) => number;
  addToCart: (item: MenuItem) => void;
  addCustomizedToCart: (item: MenuItem, variantName: string | undefined, variantPrice: number | undefined, addons: MenuItemAddOn[], quantity: number) => void;
  removeFromCart: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  handlePlaceOrder: () => Promise<void>;
  isOrdering: boolean;
  dineInTab: DineInTab | null;
  dineInScan: boolean;
  lastRef: string | null;
  orderSuccess: OrderSuccess | null;
  setOrderSuccess: (value: OrderSuccess | null) => void;
  isDark: boolean;
  toggleTheme: () => void;
}

export function useShopData(store_id: string | undefined): ShopData {
  const [store, setStore] = useState<Store | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [storeError, setStoreError] = useState(false);

  const cartKey = `shop_cart_${store_id ?? "guest"}`;
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      // Refresh / closed browser: cart comes back. Per store, so tables never mix.
      const saved = localStorage.getItem(`shop_cart_${store_id ?? "guest"}`);
      if (saved) return JSON.parse(saved) as CartItem[];
      const legacy = sessionStorage.getItem("cart");
      if (legacy) {
        localStorage.setItem(`shop_cart_${store_id ?? "guest"}`, legacy);
        return JSON.parse(legacy) as CartItem[];
      }
    } catch {
      // broken cache starts empty
    }
    return [];
  });
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [isOrdering, setIsOrdering] = useState(false);
  const placingRef = useRef(false);
  const [orderSuccess, setOrderSuccess] = useState<OrderSuccess | null>(null);
  const [tabOrders, setTabOrders] = useState<ShopTableOrder[]>([]);
  const [tabTotal, setTabTotal] = useState(0);
  const [tabLoading, setTabLoading] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [lastRef, setLastRef] = useState<string | null>(null);
  const [theatreService, setTheatreServiceState] = useState<TheatreService | null>(null);
  const [restaurantService, setRestaurantServiceState] = useState<RestaurantSelection | null>(null);
  const [isDark, setIsDark] = useState(() => localStorage.getItem("shop_theme") === "dark");

  useEffect(() => {
    try {
      localStorage.setItem(cartKey, JSON.stringify(cart));
    } catch {
      // storage full: order still works this session
    }
  }, [cart, cartKey]);

  useEffect(() => {
    if (!store_id) return;
    const fetchData = async (): Promise<void> => {
      try {
        const storeData = await storeApi.getById(store_id);
        setStore(storeData);
        const [menuResult, catResult] = await Promise.all([
          menuApi.getCustomerMenu(store_id),
          menuApi.getPublicCategories(storeData._id),
        ]);
        const categoryMap = new Map(catResult.map((c) => [c._id, c.category_name]));
        setMenuItems(menuResult.map((item) => ({ ...item, categoryName: categoryMap.get(item.category) })));
        setCategories(catResult);
      } catch {
        setStoreError(true);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [store_id]);

  const getItemQuantity = useCallback(
    (itemId: string): number => {
      return cart.find((c) => c.item_id === itemId)?.quantity ?? 0;
    },
    [cart]
  );

  const addToCart = useCallback((item: MenuItem): void => {
    setCart((prev) => {
      const existing = prev.find((c) => c.item_id === item._id);
      if (existing) {
        return prev.map((c) => c.item_id === item._id ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { item_id: item._id, item_name: item.name, item_price: item.price, quantity: 1, image: item.image }];
    });
  }, []);

  const removeFromCart = useCallback((itemId: string): void => {
    setCart((prev) => {
      const existing = prev.find((c) => (c.cart_key ?? c.item_id) === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map((c) => (c.cart_key ?? c.item_id) === itemId ? { ...c, quantity: c.quantity - 1 } : c);
      }
      return prev.filter((c) => (c.cart_key ?? c.item_id) !== itemId);
    });
  }, []);

  const updateQuantity = useCallback((itemId: string, quantity: number): void => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((c) => (c.cart_key ?? c.item_id) !== itemId));
    } else {
      setCart((prev) => prev.map((c) => (c.cart_key ?? c.item_id) === itemId ? { ...c, quantity } : c));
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
        image: item.image,
        cart_key: cartKey,
        variant: variantName,
        addons: addons.length > 0 ? addons : undefined,
      }];
    });
  }, []);

  useEffect(() => {
    if (store?.type === "theatre") {
      setTheatreServiceState(getTheatreService(store._id));
    } else if (store?.type === "restaurant") {
      setRestaurantServiceState(getRestaurantService(store._id));
    }
  }, [store]);

  const chooseTheatreService = useCallback((value: TheatreService): void => {
    if (!store) return;
    setTheatreService(store._id, value);
    setTheatreServiceState(value);
  }, [store]);

  const chooseRestaurantService = useCallback((value: RestaurantSelection): void => {
    if (!store) return;
    setRestaurantService(store._id, value);
    setRestaurantServiceState(value);
  }, [store]);

  const [searchParams] = useSearchParams();
  // Scanner QR (?scan=1) means dine-in. Straight to menu, no popup.
  // Table number comes later in the cart sheet.
  const dineInScan = store?.type === "restaurant" && searchParams.get("scan") === "1";

  useEffect(() => {
    if (!store || store.type !== "restaurant" || searchParams.get("scan") !== "1") return;
    try {
      if (!getRestaurantService(store._id)) {
        const v: RestaurantSelection = { method: "dine_in" };
        setRestaurantService(store._id, v);
        setRestaurantServiceState(v);
      }
    } catch {
      // menu still opens
    }
  }, [store, searchParams]);

  const cartSubtotal = cart.reduce((sum, item) => sum + item.item_price * item.quantity, 0);
  const charges = useMemo(() => {
    const applyDelivery =
      store?.type === "theatre"
        ? theatreService?.service === "deliver"
        : store?.type === "restaurant"
          ? restaurantService?.method === "delivery"
          : false;
    return computeCharges(store ?? {}, cartSubtotal, !!applyDelivery);
  }, [store, cartSubtotal, theatreService, restaurantService]);

  // Last payment ref: browser closed after pay still finds its token.
  useEffect(() => {
    if (!store) return;
    try {
      setLastRef(localStorage.getItem(`shop_last_ref_${store._id}`));
    } catch {
      setLastRef(null);
    }
  }, [store]);

  const clearCart = useCallback(() => {
    setCart([]);
    try {
      localStorage.removeItem(`shop_cart_${store_id ?? "guest"}`);
      sessionStorage.removeItem("cart");
    } catch {
      // order still works this session
    }
  }, [store_id]);

  const guestItems = useCallback(() => cart.map((c) => ({
    item_id: c.item_id,
    quantity: c.quantity,
    ...(c.variant ? { variant: c.variant } : {}),
    ...((c.addons ?? []).length > 0 ? { addons: (c.addons ?? []).map((a) => a.name) } : {}),
  })), [cart]);

  const cafeGuestPay = useCallback(async (): Promise<void> => {
    if (!store || cart.length === 0 || placingRef.current) return;
    placingRef.current = true;
    setIsOrdering(true);
    try {
      const key = JSON.stringify(cart.map((c) => [c.item_id, c.quantity, c.cart_key ?? "", c.variant ?? "", (c.addons ?? []).map((a) => a.name).join("+")]));
      const co = await shopGuestApi.guestCheckout(store._id, { items: guestItems(), cart_key: key });
      try {
        localStorage.setItem(`shop_last_ref_${store._id}`, co.ref);
      } catch {
        // pay still works
      }
      clearCart();
      setCartOpen(false);
      window.location.href = co.redirect_url;
    } catch {
      toast.error("Payment start failed. Try again.");
      placingRef.current = false;
      setIsOrdering(false);
    }
  }, [store, cart, guestItems, clearCart]);

  const isDineIn = store?.type === "restaurant"
    && restaurantService?.method === "dine_in"
    && !!(restaurantService?.table_number?.trim());

  const refreshTabBill = useCallback(async (silent?: boolean): Promise<void> => {
    if (!store || store.type !== "restaurant" || restaurantService?.method !== "dine_in" || !restaurantService?.table_number?.trim()) {
      setTabOrders([]);
      setTabTotal(0);
      return;
    }
    if (!silent) setTabLoading(true);
    try {
      const t = await shopGuestApi.tableOpen(store._id, restaurantService.table_number.trim());
      setTabOrders(t.orders);
      setTabTotal(t.total);
    } catch {
      // keep last bill on screen
    } finally {
      if (!silent) setTabLoading(false);
    }
  }, [store, restaurantService]);

  useEffect(() => {
    void refreshTabBill();
  }, [refreshTabBill]);

  const trackKey = store ? `shop_tracking_${store._id}` : "";

  // Closed browser / refresh mid-meal: tracking resumes, nothing lost.
  useEffect(() => {
    if (!isDineIn || !trackKey || !restaurantService?.table_number?.trim()) return;
    try {
      if (localStorage.getItem(trackKey) === restaurantService.table_number.trim()) {
        setTracking(true);
      }
    } catch {
      // menu still opens
    }
  }, [isDineIn, trackKey, restaurantService]);

  // Tab empty (paid / collected): leave tracking, forget the flag.
  useEffect(() => {
    if (!isDineIn || tabOrders.length > 0 || !tracking) return;
    setTracking(false);
    try {
      if (trackKey) localStorage.removeItem(trackKey);
    } catch {
      // ignore
    }
  }, [isDineIn, tabOrders, tracking, trackKey]);

  const addCurrentCartToTab = useCallback(async (): Promise<void> => {
    if (!store || cart.length === 0 || placingRef.current) return;
    const table = restaurantService?.table_number?.trim() ?? "";
    if (!table) {
      toast.error("Enter table number");
      return;
    }
    // One open order at a time. Server enforces the same rule.
    if (tabOrders.some((o) => o.status !== "delivered" && o.status !== "rejected")) {
      toast.error("Wait till served to order more");
      return;
    }
    placingRef.current = true;
    setIsOrdering(true);
    try {
      await shopGuestApi.tableAdd(store._id, {
        table_number: table,
        items: guestItems(),
        ...(restaurantService?.customer_phone ? { customer_phone: restaurantService.customer_phone } : {}),
      });
      clearCart();
      setCartOpen(false);
      try {
        localStorage.setItem(`shop_tracking_${store._id}`, table);
      } catch {
        // tracking still works this session
      }
      setTracking(true);
      await refreshTabBill();
      toast.success("Sent to kitchen");
    } catch {
      toast.error("Failed. Try again.");
    } finally {
      placingRef.current = false;
      setIsOrdering(false);
    }
  }, [store, cart, guestItems, restaurantService, tabOrders, clearCart, refreshTabBill]);

  const payTabNow = useCallback(async (): Promise<void> => {
    if (!store || placingRef.current) return;
    const table = restaurantService?.table_number?.trim() ?? "";
    if (!table) {
      toast.error("Enter table number");
      return;
    }
    placingRef.current = true;
    setIsOrdering(true);
    try {
      const t = await shopGuestApi.tableOpen(store._id, table);
      if (t.orders.length === 0 || t.total < 1) {
        toast.error("No open bill");
        placingRef.current = false;
        setIsOrdering(false);
        return;
      }
      const key = `tab|${table}|` + t.orders.map((o) => o.order_id).join(",");
      const co = await shopGuestApi.guestCheckout(store._id, {
        order_ids: t.orders.map((o) => o.order_id),
        table_number: table,
        ...(restaurantService?.customer_phone ? { customer_phone: restaurantService.customer_phone } : {}),
        cart_key: key,
      });
      try {
        localStorage.setItem(`shop_last_ref_${store._id}`, co.ref);
      } catch {
        // pay still works
      }
      window.location.href = co.redirect_url;
    } catch {
      toast.error("Payment start failed. Try again.");
      placingRef.current = false;
      setIsOrdering(false);
    }
  }, [store, restaurantService]);

  const payTabCounter = useCallback(async (): Promise<void> => {
    if (!store || placingRef.current) return;
    const table = restaurantService?.table_number?.trim() ?? "";
    if (!table) {
      toast.error("Enter table number");
      return;
    }
    placingRef.current = true;
    setIsOrdering(true);
    try {
      const r = await shopGuestApi.tableClose(store._id, { table_number: table, method: "counter" });
      await refreshTabBill();
      setCartOpen(false);
      setOrderSuccess({
        orderId: r.orders.join(", "),
        orderTotal: r.total,
        restaurantSelection: restaurantService ?? undefined,
        charges,
      });
    } catch {
      toast.error("Failed. Try again.");
    } finally {
      placingRef.current = false;
      setIsOrdering(false);
    }
  }, [store, restaurantService, charges, refreshTabBill]);

  const dineInTab: DineInTab | null = useMemo(() => {
    if (!isDineIn || !restaurantService?.table_number?.trim()) return null;
    return {
      tableNumber: restaurantService.table_number.trim(),
      orders: tabOrders,
      total: tabTotal,
      loading: tabLoading,
      tracking,
      setTracking,
      refresh: refreshTabBill,
      addCurrentCart: addCurrentCartToTab,
      payNow: payTabNow,
      payCounter: payTabCounter,
    };
  }, [isDineIn, restaurantService, tabOrders, tabTotal, tabLoading, tracking, refreshTabBill, addCurrentCartToTab, payTabNow, payTabCounter]);

  const handlePlaceOrder = async (): Promise<void> => {
    // Cafe scanner: UPI only, one tap, token on success.
    if (store?.type === "cafe") {
      await cafeGuestPay();
      return;
    }
    // Restaurant dine-in: cart goes to the table tab (unpaid). Pay at end.
    // Scan visits never fall through to the login checkout below.
    if (store?.type === "restaurant" && (isDineIn || dineInScan)) {
      await addCurrentCartToTab();
      return;
    }
    const paymentMethod = "upi";
    if (!store || cart.length === 0) return;
    setIsOrdering(true);
    try {
      const orderTotal = charges.total;
      const quoteResult = await quoteApi.createOrUpdate({
        quote_id: null,
        store: store._id,
        user_id: "customer",
        items: cart,
        quote_total: charges.subtotal,
      });
      const result = await orderApi.create({
        quote_id: quoteResult.quote_id,
        user_id: quoteResult.user_id,
        store: store._id,
        items: cart.map((item) => ({
          item_id: item.item_id,
          item_name: item.item_name,
          item_price: item.item_price,
          quantity: item.quantity,
          row_total: item.item_price * item.quantity,
        })),
        order_total: orderTotal,
        payment_method: paymentMethod,
        order_type: "website",
        status: "pending",
        payment_status: "unpaid",
        ...(theatreService && { theatre_service: theatreService }),
        ...(restaurantService && {
          restaurant_service: {
            method: restaurantService.method,
            ...(restaurantService.table_number ? { table_number: restaurantService.table_number } : {}),
            ...(restaurantService.location ? { location: restaurantService.location } : {}),
          },
          ...(restaurantService.customer_phone ? { customer_phone: restaurantService.customer_phone } : {}),
        }),
      });
      clearCart();
      setCartOpen(false);

      if (paymentMethod === "upi") {
        const payment = await paymentApi.initiate(result.order_id);
        window.PhonePeCheckout.transact({
          tokenUrl: payment.checkout_url,
          type: "IFRAME",
          callback: async (response) => {
            if (response === "CONCLUDED") {
              try {
                const statusResult = await paymentApi.getStatus(result.order_id);
                if (statusResult.payment_status === "paid") {
                  setOrderSuccess({ orderId: result.order_id, orderTotal, transactionId: statusResult.transaction_id || undefined, theatreService: theatreService ?? undefined, restaurantSelection: restaurantService ?? undefined, charges });
                } else {
                  toast.error("Payment was not completed. Please try again.");
                }
              } catch {
                toast.error("Could not verify payment status.");
              }
            } else {
              toast.error("Payment was cancelled.");
            }
          },
        });
      } else {
        setOrderSuccess({ orderId: result.order_id, orderTotal, theatreService: theatreService ?? undefined, restaurantSelection: restaurantService ?? undefined, charges });
      }
    } catch {
      toast.error("Failed to place order. Please try again.");
    } finally {
      setIsOrdering(false);
    }
  };

  const toggleTheme = (): void => {
    setIsDark((prev) => {
      const next = !prev;
      localStorage.setItem("shop_theme", next ? "dark" : "light");
      return next;
    });
  };

  const filteredItems = menuItems.filter((item) => {
    const matchesCategory = !selectedCategory || item.category === selectedCategory;
    const matchesSearch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const cartTotal = charges.total;
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return {
    store,
    loading,
    storeError,
    storeIdentifier: store_id ?? "",
    categories,
    filteredItems,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    cart,
    cartOpen,
    setCartOpen,
    cartTotal,
    cartCount,
    charges,
    theatreService,
    chooseTheatreService,
    restaurantService,
    chooseRestaurantService,
    getItemQuantity,
    addToCart,
    addCustomizedToCart,
    removeFromCart,
    updateQuantity,
    handlePlaceOrder,
    isOrdering,
    dineInTab,
    dineInScan,
    lastRef,
    orderSuccess,
    setOrderSuccess,
    isDark,
    toggleTheme,
  };
}
