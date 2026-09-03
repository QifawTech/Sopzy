import { useState } from "react";
import { Footprints, Truck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheatreScreensPublic } from "@/lib/queries";
import type { TheatreService, TheatreServiceType } from "@/types";

interface TheatreServiceDialogProps {
  storeId: string;
  storeName: string;
  onSubmit: (value: TheatreService) => void;
}

export function TheatreServiceDialog({ storeId, storeName, onSubmit }: TheatreServiceDialogProps) {
  const [service, setService] = useState<TheatreServiceType | null>(null);
  const [screen, setScreen] = useState("");
  const [seatNumber, setSeatNumber] = useState("");
  const { data: screens = [], isLoading: screensLoading } = useTheatreScreensPublic(storeId);

  const canSubmit = service === "self" || (service === "deliver" && screen.trim() !== "" && seatNumber.trim() !== "");

  const handleSubmit = (): void => {
    if (!service || !canSubmit) return;
    if (service === "self") {
      onSubmit({ service });
    } else {
      onSubmit({ service, screen: screen.trim(), seat_number: seatNumber.trim() });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="relative bg-white dark:bg-gray-900 rounded-2xl p-6 max-w-sm w-full transition-colors">
        <h2 className="text-xl font-bold text-heading dark:text-white mb-1">Welcome to {storeName}</h2>
        <p className="text-sm text-subtle dark:text-gray-400 mb-5">How would you like to receive your order?</p>

        <div className="grid grid-cols-2 gap-3 mb-5">
          <button
            type="button"
            onClick={() => setService("self")}
            className={cn(
              "flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors",
              service === "self"
                ? "border-coral bg-coral/10 text-coral"
                : "border-card-border dark:border-gray-700 text-subtle dark:text-gray-300 hover:border-coral/50"
            )}
          >
            <Footprints size={24} />
            <span className="text-sm font-medium">Self Pickup</span>
          </button>
          <button
            type="button"
            onClick={() => setService("deliver")}
            className={cn(
              "flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors",
              service === "deliver"
                ? "border-coral bg-coral/10 text-coral"
                : "border-card-border dark:border-gray-700 text-subtle dark:text-gray-300 hover:border-coral/50"
            )}
          >
            <Truck size={24} />
            <span className="text-sm font-medium">Deliver to Seat</span>
          </button>
        </div>

        {service === "deliver" && (
          <div className="space-y-3 mb-5">
            <div>
              <label className="block text-sm font-medium text-heading dark:text-white mb-1">Screen</label>
              <select
                value={screen}
                onChange={(e) => setScreen(e.target.value)}
                disabled={screensLoading || screens.length === 0}
                className="w-full px-3 py-2 text-sm bg-muted-bg dark:bg-gray-800 dark:text-white rounded-lg border border-card-border dark:border-gray-700 disabled:opacity-50"
              >
                <option value="">
                  {screensLoading ? "Loading screens..." : screens.length === 0 ? "No screens available" : "Select Screen"}
                </option>
                {screens.map((s) => (
                  <option key={s._id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-heading dark:text-white mb-1">Seat Number</label>
              <input
                type="text"
                value={seatNumber}
                onChange={(e) => setSeatNumber(e.target.value)}
                placeholder="e.g. H12"
                className="w-full px-3 py-2 text-sm bg-muted-bg dark:bg-gray-800 dark:text-white rounded-lg border border-card-border dark:border-gray-700"
              />
            </div>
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
