import { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { storeApi, menuApi, orderApi, quoteApi, paymentApi } from "@/lib/api";
import { getTheatreService, setTheatreService } from "@/components/shop/theatreService";
import { getRestaurantService, setRestaurantService } from "@/components/shop/restaurantService";
import { computeCharges } from "@/lib/charges";
import type { Store, MenuItem, MenuCategory, CartItem, OrderSuccess, CartCharges, TheatreService, RestaurantSelection } from "@/types";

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
  removeFromCart: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  handlePlaceOrder: () => Promise<void>;
  isOrdering: boolean;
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

  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = sessionStorage.getItem("cart");
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [isOrdering, setIsOrdering] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<OrderSuccess | null>(null);
  const [theatreService, setTheatreServiceState] = useState<TheatreService | null>(null);
  const [restaurantService, setRestaurantServiceState] = useState<RestaurantSelection | null>(null);
  const [isDark, setIsDark] = useState(() => localStorage.getItem("shop_theme") === "dark");

  useEffect(() => {
    sessionStorage.setItem("cart", JSON.stringify(cart));
  }, [cart]);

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
      const existing = prev.find((c) => c.item_id === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map((c) => c.item_id === itemId ? { ...c, quantity: c.quantity - 1 } : c);
      }
      return prev.filter((c) => c.item_id !== itemId);
    });
  }, []);

  const updateQuantity = useCallback((itemId: string, quantity: number): void => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((c) => c.item_id !== itemId));
    } else {
      setCart((prev) => prev.map((c) => c.item_id === itemId ? { ...c, quantity } : c));
    }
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

  const handlePlaceOrder = async (): Promise<void> => {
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
      setCart([]);
      sessionStorage.removeItem("cart");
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
    removeFromCart,
    updateQuantity,
    handlePlaceOrder,
    isOrdering,
    orderSuccess,
    setOrderSuccess,
    isDark,
    toggleTheme,
  };
}
