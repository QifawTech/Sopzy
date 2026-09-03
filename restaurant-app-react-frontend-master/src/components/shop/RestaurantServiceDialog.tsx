import { useState } from "react";
import { UtensilsCrossed, ShoppingBag, Bike } from "lucide-react";
import { cn } from "@/lib/utils";
import { LocationPicker } from "@/components/shop/LocationPicker";
import type { RestaurantSelection, RestaurantMethod, RestaurantLocation } from "@/types";

interface RestaurantServiceDialogProps {
  storeName: string;
  onSubmit: (value: RestaurantSelection) => void;
}

const METHODS: { value: RestaurantMethod; label: string; icon: typeof UtensilsCrossed }[] = [
  { value: "dine_in", label: "Dine-in", icon: UtensilsCrossed },
  { value: "takeaway", label: "Takeaway", icon: ShoppingBag },
  { value: "delivery", label: "Delivery", icon: Bike },
];

export function RestaurantServiceDialog({ storeName, onSubmit }: RestaurantServiceDialogProps) {
  const [method, setMethod] = useState<RestaurantMethod | null>(null);
  const [tableNumber, setTableNumber] = useState("");
  const [mobile, setMobile] = useState("");
  const [location, setLocation] = useState<RestaurantLocation | null>(null);

  const canSubmit =
    method === "dine_in"
      ? tableNumber.trim() !== ""
      : method === "takeaway"
        ? mobile.trim() !== ""
        : method === "delivery"
          ? mobile.trim() !== "" && location !== null
          : false;

  const handleSubmit = (): void => {
    if (!method || !canSubmit) return;
    onSubmit({
      method,
      ...(method === "dine_in" && tableNumber.trim() ? { table_number: tableNumber.trim() } : {}),
      ...(mobile.trim() ? { customer_phone: mobile.trim() } : {}),
      ...(method === "delivery" && location ? { location } : {}),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="relative bg-white dark:bg-gray-900 rounded-2xl p-6 max-w-sm w-full transition-colors">
        <h2 className="text-xl font-bold text-heading dark:text-white mb-1">Welcome to {storeName}</h2>
        <p className="text-sm text-subtle dark:text-gray-400 mb-5">How would you like to order?</p>

        <div className="grid grid-cols-3 gap-3 mb-5">
          {METHODS.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => setMethod(m.value)}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors",
                  method === m.value
                    ? "border-coral bg-coral/10 text-coral"
                    : "border-card-border dark:border-gray-700 text-subtle dark:text-gray-300 hover:border-coral/50"
                )}
              >
                <Icon size={22} />
                <span className="text-xs font-medium">{m.label}</span>
              </button>
            );
          })}
        </div>

        {method && (
          <div className="space-y-3 mb-5">
            {method === "dine_in" && (
              <div>
                <label className="block text-sm font-medium text-heading dark:text-white mb-1">Table Number</label>
                <input
                  type="text"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="e.g. 12"
                  className="w-full px-3 py-2 text-sm bg-muted-bg dark:bg-gray-800 dark:text-white rounded-lg border border-card-border dark:border-gray-700"
                />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-heading dark:text-white mb-1">
                Mobile Number
                {method === "dine_in" ? <span className="text-subtle font-normal"> (optional)</span> : <span className="text-danger"> *</span>}
              </label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Enter mobile number"
                className="w-full px-3 py-2 text-sm bg-muted-bg dark:bg-gray-800 dark:text-white rounded-lg border border-card-border dark:border-gray-700"
              />
            </div>
            {method === "delivery" && (
              <div>
                <label className="block text-sm font-medium text-heading dark:text-white mb-1">
                  Delivery Location<span className="text-danger"> *</span>
                </label>
                <LocationPicker value={location} onChange={setLocation} />
              </div>
            )}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="w-full px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Continue to Menu
        </button>
      </div>
    </div>
  );
}
