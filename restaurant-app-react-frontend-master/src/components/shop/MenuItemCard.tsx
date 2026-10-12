import { Plus, Minus, UtensilsCrossed } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { MenuItem } from "@/types";

interface MenuItemCardProps {
  item: MenuItem;
  quantity: number;
  onAdd: () => void;
  onRemove: () => void;
  onCustomize?: () => void;
}

export function MenuItemCard({ item, quantity, onAdd, onRemove, onCustomize }: MenuItemCardProps) {
  const hasOptions = (item.variants?.length ?? 0) > 0 || (item.add_ons?.length ?? 0) > 0;
  const lowest = item.variants && item.variants.length > 0
    ? Math.min(...item.variants.map((v) => v.price))
    : item.price;
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-card-border dark:border-gray-700 overflow-hidden shadow-sm transition-colors">
      <div className="aspect-[4/3] bg-muted-bg dark:bg-gray-700 flex items-center justify-center overflow-hidden">
        {item.image ? (
          <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
        ) : (
          <UtensilsCrossed size={32} className="text-gray-300 dark:text-gray-500" />
        )}
      </div>
      <div className="p-3">
        <h3 className="text-sm font-medium text-heading dark:text-white truncate">{item.name}</h3>
        {item.categoryName && (
          <p className="text-xs text-subtle dark:text-gray-400 mt-0.5">{item.categoryName}</p>
        )}
        <div className="flex items-center justify-between mt-2">
          <span className="text-sm font-semibold text-heading dark:text-white">
            {onCustomize && hasOptions ? `Starting ${formatCurrency(lowest)}` : formatCurrency(item.price)}
          </span>
          {onCustomize ? (
            <button
              onClick={onCustomize}
              className="flex items-center gap-1 px-3 py-1 text-xs font-medium text-heading dark:text-white border border-card-border dark:border-gray-600 rounded-md hover:bg-muted-bg dark:hover:bg-gray-700 transition-colors"
            >
              <Plus size={14} />
              Add
            </button>
          ) : quantity === 0 ? (
            <button
              onClick={onAdd}
              className="flex items-center gap-1 px-3 py-1 text-xs font-medium text-heading dark:text-white border border-card-border dark:border-gray-600 rounded-md hover:bg-muted-bg dark:hover:bg-gray-700 transition-colors"
            >
              <Plus size={14} />
              Add
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button onClick={onRemove} className="w-7 h-7 flex items-center justify-center rounded-md bg-gray-100 dark:bg-gray-700 text-heading dark:text-white hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
                <Minus size={14} />
              </button>
              <span className="text-sm font-medium w-5 text-center dark:text-white">{quantity}</span>
              <button onClick={onAdd} className="w-7 h-7 flex items-center justify-center rounded-md bg-coral text-white hover:bg-coral-hover transition-colors">
                <Plus size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
