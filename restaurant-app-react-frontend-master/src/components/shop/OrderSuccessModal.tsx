import { CheckCircle } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { TheatreService, RestaurantSelection, CartCharges } from "@/types";

interface OrderSuccessModalProps {
  isOpen: boolean;
  orderId: string;
  orderTotal: number;
  transactionId?: string;
  theatreService?: TheatreService;
  restaurantSelection?: RestaurantSelection;
  charges?: CartCharges;
  onClose: () => void;
}

const restaurantMethodLabel: Record<RestaurantSelection["method"], string> = {
  dine_in: "Dine-in",
  takeaway: "Takeaway",
  delivery: "Delivery",
};

export function OrderSuccessModal({ isOpen, orderId, orderTotal, theatreService, restaurantSelection, charges, onClose }: OrderSuccessModalProps) {
  if (!isOpen) return null;

  const gstShown = !!charges && charges.gstAmount > 0;
  const showBreakdown = !!charges && (gstShown || charges.deliveryFee > 0 || charges.gstExempt);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white dark:bg-gray-900 rounded-2xl p-8 max-w-sm w-full text-center transition-colors">
        <CheckCircle size={56} className="text-success mx-auto mb-4" />
        <h2 className="text-xl font-bold text-heading dark:text-white mb-2">Order Placed!</h2>
        <p className="text-sm text-subtle dark:text-gray-400 mb-4">Your order has been placed successfully.</p>
        <div className="bg-muted-bg dark:bg-gray-800 rounded-lg p-4 mb-6 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-subtle dark:text-gray-400">Order ID</span>
            <span className="font-medium text-heading dark:text-white">{orderId}</span>
          </div>
          {showBreakdown && charges && (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-subtle dark:text-gray-400">Subtotal</span>
                <span className="font-medium text-heading dark:text-white">
                  {formatCurrency(charges.gstInclusive ? charges.subtotal - charges.gstAmount : charges.subtotal)}
                </span>
              </div>
              {gstShown && (
                <>
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle dark:text-gray-400">{charges.gstInclusive ? "Incl. CGST" : "CGST"} ({charges.gstPercent / 2}%)</span>
                    <span className="font-medium text-heading dark:text-white">{formatCurrency(charges.cgstAmount)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-subtle dark:text-gray-400">{charges.gstInclusive ? "Incl. SGST" : "SGST"} ({charges.gstPercent / 2}%)</span>
                    <span className="font-medium text-heading dark:text-white">{formatCurrency(charges.sgstAmount)}</span>
                  </div>
                </>
              )}
              {charges.gstExempt && (
                <div className="flex justify-between text-sm">
                  <span className="text-subtle dark:text-gray-400">GST</span>
                  <span className="font-medium text-heading dark:text-white">Exempt</span>
                </div>
              )}
              {charges.deliveryFee > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-subtle dark:text-gray-400">Delivery Fee</span>
                  <span className="font-medium text-heading dark:text-white">{formatCurrency(charges.deliveryFee)}</span>
                </div>
              )}
            </>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-subtle dark:text-gray-400">Order Total</span>
            <span className="font-semibold text-heading dark:text-white">{formatCurrency(orderTotal)}</span>
          </div>
          {/* {transactionId && (
            <div className="flex justify-between text-sm">
              <span className="text-subtle dark:text-gray-400">Transaction ID</span>
              <span className="font-medium text-heading dark:text-white">{transactionId}</span>
            </div>
          )} */}
          {theatreService && (
            <div className="flex justify-between text-sm">
              <span className="text-subtle dark:text-gray-400">Service</span>
              <span className="font-medium text-heading dark:text-white">
                {theatreService.service === "deliver" ? "Deliver to Seat" : "Self Pickup"}
              </span>
            </div>
          )}
          {theatreService?.service === "deliver" && theatreService.screen && (
            <div className="flex justify-between text-sm">
              <span className="text-subtle dark:text-gray-400">Screen</span>
              <span className="font-medium text-heading dark:text-white">{theatreService.screen}</span>
            </div>
          )}
          {theatreService?.service === "deliver" && theatreService.seat_number && (
            <div className="flex justify-between text-sm">
              <span className="text-subtle dark:text-gray-400">Seat</span>
              <span className="font-medium text-heading dark:text-white">{theatreService.seat_number}</span>
            </div>
          )}
          {restaurantSelection && (
            <div className="flex justify-between text-sm">
              <span className="text-subtle dark:text-gray-400">Service</span>
              <span className="font-medium text-heading dark:text-white">{restaurantMethodLabel[restaurantSelection.method]}</span>
            </div>
          )}
          {restaurantSelection?.method === "dine_in" && restaurantSelection.table_number && (
            <div className="flex justify-between text-sm">
              <span className="text-subtle dark:text-gray-400">Table</span>
              <span className="font-medium text-heading dark:text-white">{restaurantSelection.table_number}</span>
            </div>
          )}
        </div>
        <button
          onClick={onClose}
          className="w-full px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover transition-colors"
        >
          Continue Shopping
        </button>
      </div>
    </div>
  );
}
