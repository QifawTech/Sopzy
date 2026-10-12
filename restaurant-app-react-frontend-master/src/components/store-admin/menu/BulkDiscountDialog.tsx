import { useState } from "react";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";
import { menuApi } from "@/lib/api";
import type { MenuItem } from "@/types";

interface BulkDiscountDialogProps {
  isOpen: boolean;
  onClose: () => void;
  items: MenuItem[];
  onSuccess: () => void;
}

// Late-night style: one % hits many dishes at once. Scope All or Active
// only. 0 removes discounts. POS ignores these, app only.
export function BulkDiscountDialog({ isOpen, onClose, items, onSuccess }: BulkDiscountDialogProps) {
  const [pct, setPct] = useState("");
  const [scope, setScope] = useState<"all" | "active">("all");
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const pctNum = Math.min(90, Math.max(0, parseFloat(pct) || 0));
  const targets = items.filter((i) => (scope === "active" ? i.status : true));
  const totalOff = targets.reduce((s, i) => s + (i.price * pctNum) / 100, 0);

  const handleApply = async (): Promise<void> => {
    if (targets.length === 0) {
      toast.error("No dishes in scope");
      return;
    }
    setIsLoading(true);
    try {
      for (const item of targets) {
        await menuApi.updateItem(item._id, { offer_type: pctNum > 0 ? "percent" : "none", discount_percent: pctNum });
      }
      toast.success(pctNum > 0 ? `${pctNum}% off on ${targets.length} dishes` : `Discount off on ${targets.length} dishes`);
      onSuccess();
      onClose();
      setPct("");
    } catch {
      toast.error("Bulk update failed midway");
      onSuccess();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-card-border">
          <div>
            <h3 className="text-sm font-semibold text-heading">Discount all</h3>
            <p className="text-xs text-subtle mt-0.5">{targets.length} dishes in scope</p>
          </div>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(["all", "active"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`px-3 py-2 text-sm font-medium rounded-lg border transition-colors capitalize ${scope === s ? "bg-heading text-white border-heading" : "border-card-border text-heading hover:bg-muted-bg"}`}
              >
                {s === "all" ? "All dishes" : "Active only"}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm text-heading">Discount % <span className="text-xs text-subtle">(0 removes)</span></label>
            <input
              autoFocus
              type="number"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleApply(); }}
              placeholder="50"
              min="0"
              max="90"
              className="w-24 px-3 py-2 text-sm border border-card-border rounded-lg text-right"
            />
          </div>
          <div className="flex items-center justify-between text-sm bg-muted-bg rounded-lg px-3 py-2.5">
            <span className="text-subtle">Total off</span>
            <span className="font-semibold text-coral">-{formatCurrency(totalOff)}</span>
          </div>
        </div>
        <div className="px-5 py-4 border-t border-card-border flex gap-2">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            disabled={isLoading || targets.length === 0}
            className="flex-1 px-4 py-2.5 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover disabled:opacity-50"
          >
            {isLoading ? "Applying..." : "Apply"}
          </button>
        </div>
      </div>
    </div>
  );
}
