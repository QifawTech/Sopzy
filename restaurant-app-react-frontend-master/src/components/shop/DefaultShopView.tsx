import { useState } from "react";
import { ShoppingCart, Smartphone, Receipt } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { ShopHeader } from "@/components/shop/ShopHeader";
import { MenuItemCard } from "@/components/shop/MenuItemCard";
import { ItemDetailSheet } from "@/components/shop/ItemDetailSheet";
import { CartSheet } from "@/components/shop/CartSheet";
import { DineInTrackingView } from "@/components/shop/DineInTrackingView";
import { OrderSuccessModal } from "@/components/shop/OrderSuccessModal";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { SopzySplash } from "@/components/shop/SopzySplash";
import type { ShopViewProps, MenuItem } from "@/types";

export function DefaultShopView({
  store,
  storeIdentifier,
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
  getItemQuantity,
  addToCart,
  addCustomizedToCart,
  removeFromCart,
  updateQuantity,
  restaurantService,
  chooseRestaurantService,
  handlePlaceOrder,
  isOrdering,
  dineInTab,
  dineInScan,
  lastRef,
  orderSuccess,
  setOrderSuccess,
  isDark,
  toggleTheme,
}: ShopViewProps) {
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);
  const isRestaurant = store.type === "restaurant";
  const isCafe = store.type === "cafe";
  // Table box for every dine-in (scan, popup, saved) — never flag-dependent.
  const showTableBox = dineInScan || (isRestaurant && restaurantService?.method === "dine_in");
  const needsSheet = (item: MenuItem): boolean =>
    isRestaurant && ((item.variants?.length ?? 0) > 0 || (item.add_ons?.length ?? 0) > 0);
  return (
    <>
      <div className="hidden lg:flex lg:flex-col lg:items-center lg:justify-center lg:min-h-screen lg:p-8 lg:text-center bg-muted-bg">
        <div className="max-w-md mx-auto bg-white rounded-xl shadow-lg p-8 border border-card-border">
          <Smartphone size={56} className="text-heading mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-heading mb-2">Mobile Only</h2>
          <p className="text-subtle mb-4">
            This ordering experience is optimized for mobile devices only.
          </p>
          <p className="text-sm text-subtle">
            Please access this page from your mobile device or tablet to browse the menu and place orders.
          </p>
        </div>
      </div>

      <SopzySplash />

      <div className={`lg:hidden min-h-screen bg-muted-bg dark:bg-gray-950 transition-colors ${isDark ? "dark" : ""}`}>
        <ShopHeader
          storeName={store.name}
          storeLogo={store.logo}
          categories={categories}
          selectedCategory={selectedCategory}
          onCategorySelect={setSelectedCategory}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          lastRef={lastRef}
          minimal={!!(dineInTab && dineInTab.tracking)}
        />

        {dineInTab && dineInTab.tracking && (
          <DineInTrackingView tab={dineInTab} isOrdering={isOrdering} />
        )}
        {!(dineInTab && dineInTab.tracking) && (
        <div className="p-4">
          {dineInTab && dineInTab.orders.length > 0 && (
            <button
              onClick={() => dineInTab.setTracking(true)}
              className="w-full mb-3 flex items-center gap-2 px-4 py-3 bg-white dark:bg-gray-900 border border-card-border dark:border-gray-700 rounded-xl"
            >
              <Receipt size={18} className="text-coral" />
              <span className="text-sm font-medium text-heading dark:text-white flex-1 text-left">
                Table {dineInTab.tableNumber} · {dineInTab.orders.length} order{dineInTab.orders.length > 1 ? "s" : ""} · live status
              </span>
              <span className="text-sm font-bold text-heading dark:text-white">{formatCurrency(dineInTab.total)}</span>
            </button>
          )}
          {filteredItems.length === 0 ? (
            <p className="text-center text-subtle dark:text-gray-400 py-12">No menu items found</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {filteredItems.map((item) => (
                <MenuItemCard
                  key={item._id}
                  item={item}
                  quantity={getItemQuantity(item._id)}
                  onAdd={() => addToCart(item)}
                  onRemove={() => removeFromCart(item._id)}
                  onCustomize={needsSheet(item) ? () => setCustomizing(item) : undefined}
                />
              ))}
            </div>
          )}
        </div>
        )}

        {!(dineInTab && dineInTab.tracking) && (
        <ShopFooter storeIdentifier={storeIdentifier} storeName={store.name} />
        )}

        {!(dineInTab && dineInTab.tracking) && cartCount > 0 && (
          <button
            onClick={() => setCartOpen(true)}
            className="fixed bottom-4 left-4 right-4 flex items-center justify-between px-4 py-3 bg-coral text-white rounded-xl shadow-lg z-30"
          >
            <div className="flex items-center gap-2">
              <ShoppingCart size={20} />
              <span className="font-medium">{cartCount} items</span>
            </div>
            <span className="font-bold">{formatCurrency(cartTotal)}</span>
          </button>
        )}


        <CartSheet
          items={cart}
          charges={charges}
          isOpen={cartOpen}
          onClose={() => setCartOpen(false)}
          onUpdateQuantity={updateQuantity}
          onRemoveItem={(id) => updateQuantity(id, 0)}
          onPlaceOrder={handlePlaceOrder}
          isOrdering={isOrdering}
          placeLabel={isCafe ? "Pay Now" : (dineInTab || dineInScan) ? "Send to Kitchen" : undefined}
          tableNumber={showTableBox ? (restaurantService?.table_number ?? "") : undefined}
          onTableNumber={showTableBox ? (v) => chooseRestaurantService({
            method: "dine_in",
            ...(v.trim() ? { table_number: v.trim() } : {}),
            ...(restaurantService?.customer_phone ? { customer_phone: restaurantService.customer_phone } : {}),
          }) : undefined}
        />

        <ItemDetailSheet
          item={customizing}
          isOpen={!!customizing}
          onClose={() => setCustomizing(null)}
          onAdd={(item, variantName, variantPrice, addons, quantity) =>
            addCustomizedToCart(item, variantName, variantPrice, addons, quantity)
          }
        />

        <OrderSuccessModal
          isOpen={!!orderSuccess}
          orderId={orderSuccess?.orderId ?? ""}
          orderTotal={orderSuccess?.orderTotal ?? 0}
          transactionId={orderSuccess?.transactionId}
          theatreService={orderSuccess?.theatreService}
          restaurantSelection={orderSuccess?.restaurantSelection}
          charges={orderSuccess?.charges}
          onClose={() => setOrderSuccess(null)}
        />
      </div>
    </>
  );
}
