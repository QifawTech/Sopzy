import { X, Plus, Minus, Trash2, Loader2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { CartItem, CartCharges } from "@/types";

interface CartSheetProps {
  items: CartItem[];
  charges: CartCharges;
  isOpen: boolean;
  onClose: () => void;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onRemoveItem: (itemId: string) => void;
  onPlaceOrder: () => void;
  isOrdering: boolean;
  placeLabel?: string;
  tableNumber?: string;
  onTableNumber?: (value: string) => void;
}

export function CartSheet({
  items,
  charges,
  isOpen,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onPlaceOrder,
  isOrdering,
  placeLabel,
  tableNumber,
  onTableNumber,
}: CartSheetProps) {
  const hasGst = charges.gstAmount > 0;
  const showBreakdown = hasGst || charges.deliveryFee > 0 || charges.gstExempt;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="absolute bottom-0 left-0 right-0 bg-white dark:bg-gray-900 rounded-t-2xl max-h-[80vh] flex flex-col animate-slide-up transition-colors">
        <div className="flex items-center justify-between p-4 border-b border-card-border dark:border-gray-700">
          <h2 className="text-lg font-bold text-heading dark:text-white">
            Your Order <span className="text-sm font-normal text-subtle dark:text-gray-400">({items.length} items)</span>
          </h2>
          <button onClick={onClose} className="p-1 text-subtle dark:text-gray-400 hover:text-heading dark:hover:text-white">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {onTableNumber !== undefined && (
            <div className="mb-3 flex items-center gap-2">
              <label className="text-sm font-medium text-heading dark:text-white whitespace-nowrap">Table Number</label>
              <input
                type="text"
                value={tableNumber ?? ""}
                onChange={(e) => onTableNumber(e.target.value)}
                placeholder="e.g. 12"
                inputMode="numeric"
                className="flex-1 px-3 py-2 text-sm bg-muted-bg dark:bg-gray-800 dark:text-white rounded-lg border border-card-border dark:border-gray-700"
              />
            </div>
          )}
          {items.length === 0 ? (
            <p className="text-center text-subtle dark:text-gray-400 py-8">Your cart is empty</p>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.cart_key ?? item.item_id} className="flex items-center gap-3 p-3 bg-muted-bg dark:bg-gray-800 rounded-lg">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-heading dark:text-white truncate">{item.item_name}</p>
                    {(item.variant || (item.addons?.length ?? 0) > 0) && (
                      <p className="text-xs text-subtle dark:text-gray-400 truncate">
                        {[item.variant, (item.addons ?? []).map((a) => a.name).join(", ")].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    <p className="text-sm text-heading dark:text-gray-300">{formatCurrency(item.item_price)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onUpdateQuantity(item.cart_key ?? item.item_id, item.quantity - 1)}
                      className="w-7 h-7 flex items-center justify-center rounded bg-white dark:bg-gray-700 border border-card-border dark:border-gray-600 text-heading dark:text-white"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="text-sm font-medium w-5 text-center dark:text-white">{item.quantity}</span>
                    <button
                      onClick={() => onUpdateQuantity(item.cart_key ?? item.item_id, item.quantity + 1)}
                      className="w-7 h-7 flex items-center justify-center rounded bg-coral text-white"
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      onClick={() => onRemoveItem(item.cart_key ?? item.item_id)}
                      className="w-7 h-7 flex items-center justify-center rounded text-danger hover:bg-red-50 dark:hover:bg-red-900/30"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-4 border-t border-card-border dark:border-gray-700">
            {showBreakdown ? (
              <div className="space-y-2 mb-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-subtle dark:text-gray-400">Subtotal</span>
                  <span className="font-medium text-heading dark:text-white">
                    {formatCurrency(charges.gstInclusive ? charges.subtotal - charges.gstAmount : charges.subtotal)}
                  </span>
                </div>
                {hasGst && (
                  <>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-subtle dark:text-gray-400">{charges.gstInclusive ? "Incl. CGST" : "CGST"} ({charges.gstPercent / 2}%)</span>
                      <span className="font-medium text-heading dark:text-white">{formatCurrency(charges.cgstAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-subtle dark:text-gray-400">{charges.gstInclusive ? "Incl. SGST" : "SGST"} ({charges.gstPercent / 2}%)</span>
                      <span className="font-medium text-heading dark:text-white">{formatCurrency(charges.sgstAmount)}</span>
                    </div>
                  </>
                )}
                {charges.gstExempt && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-subtle dark:text-gray-400">GST</span>
                    <span className="font-medium text-heading dark:text-white">Exempt</span>
                  </div>
                )}
                {charges.deliveryFee > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-subtle dark:text-gray-400">Delivery Fee</span>
                    <span className="font-medium text-heading dark:text-white">{formatCurrency(charges.deliveryFee)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-card-border dark:border-gray-700">
                  <span className="text-sm font-semibold text-heading dark:text-white">Total</span>
                  <span className="text-lg font-bold text-heading dark:text-white">{formatCurrency(charges.total)}</span>
                </div>
              </div>
            ) : (
              <div className="mb-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-heading dark:text-white">Total</span>
                  <span className="text-lg font-bold text-heading dark:text-white">{formatCurrency(charges.total)}</span>
                </div>
              </div>
            )}
            <button
              onClick={onPlaceOrder}
              disabled={isOrdering}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-coral text-white font-semibold rounded-lg hover:bg-coral-hover transition-colors disabled:opacity-50"
            >
              {isOrdering ? <Loader2 size={16} className="animate-spin" /> : null}
              {placeLabel ?? "Pay"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
