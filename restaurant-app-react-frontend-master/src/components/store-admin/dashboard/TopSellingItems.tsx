import { formatCurrency } from "@/lib/utils";
import type { TopSellingItem } from "@/types";

interface TopSellingItemsProps {
  items: TopSellingItem[];
}

export function TopSellingItems({ items }: TopSellingItemsProps) {
  if (items.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-card-border p-6">
        <h3 className="text-sm font-semibold text-heading mb-4">Top Selling Items</h3>
        <p className="text-sm text-subtle">No data available</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-card-border p-6">
      <h3 className="text-sm font-semibold text-heading mb-4">Top Selling Items</h3>
      <div className="space-y-3">
        {items.map((item, index) => (
          <div key={item.item_name} className="flex items-center gap-3">
            <span className="w-6 h-6 rounded-full bg-muted-bg text-xs font-bold text-heading flex items-center justify-center shrink-0">
              {index + 1}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-heading truncate">{item.item_name}</p>
              <p className="text-xs text-subtle">{item.quantity_sold} sold</p>
            </div>
            <span className="text-sm font-semibold text-heading">{formatCurrency(item.revenue)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
