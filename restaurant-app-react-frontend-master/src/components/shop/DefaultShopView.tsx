import { ShoppingCart, Smartphone } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { ShopHeader } from "@/components/shop/ShopHeader";
import { MenuItemCard } from "@/components/shop/MenuItemCard";
import { CartSheet } from "@/components/shop/CartSheet";
import { OrderSuccessModal } from "@/components/shop/OrderSuccessModal";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { SopzySplash } from "@/components/shop/SopzySplash";
import type { ShopViewProps } from "@/types";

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
  removeFromCart,
  updateQuantity,
  handlePlaceOrder,
  isOrdering,
  orderSuccess,
  setOrderSuccess,
  isDark,
  toggleTheme,
}: ShopViewProps) {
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
        />

        <div className="p-4">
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
                />
              ))}
            </div>
          )}
        </div>

        <ShopFooter storeIdentifier={storeIdentifier} storeName={store.name} />

        {cartCount > 0 && (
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
