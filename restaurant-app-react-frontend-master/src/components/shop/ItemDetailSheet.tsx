import { useState, useEffect } from "react";
import { X, Plus, Minus, UtensilsCrossed } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { MenuItem, MenuItemAddOn } from "@/types";

interface ItemDetailSheetProps {
  item: MenuItem | null;
  isOpen: boolean;
  onClose: () => void;
  onAdd: (item: MenuItem, variantName: string | undefined, variantPrice: number | undefined, addons: MenuItemAddOn[], quantity: number) => void;
}

export function ItemDetailSheet({ item, isOpen, onClose, onAdd }: ItemDetailSheetProps) {
  const variants = item?.variants ?? [];
  const addOns = item?.add_ons ?? [];
  const [variantIdx, setVariantIdx] = useState(0);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (item) {
      setVariantIdx(0);
      setTicked(new Set());
      setQuantity(1);
    }
  }, [item]);

  if (!isOpen || !item) return null;

  const toggleAddon = (idx: number): void => {
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const baseUnit = variants.length > 0 ? variants[variantIdx].price : item.price;
  const chosenAddons = addOns.filter((_, i) => ticked.has(i));
  const unitPrice = baseUnit + chosenAddons.reduce((s, a) => s + a.price, 0);
  const total = unitPrice * quantity;

  const handleAdd = (): void => {
    onAdd(
      item,
      variants.length > 0 ? variants[variantIdx].name : undefined,
      variants.length > 0 ? variants[variantIdx].price : undefined,
      chosenAddons,
      quantity
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl max-h-[80vh] flex flex-col animate-slide-up">
        <div className="flex items-center gap-2.5 px-4 pt-3 pb-2.5 border-b border-card-border dark:border-gray-700">
          <div className="w-10 h-10 rounded-lg bg-muted-bg dark:bg-gray-700 flex items-center justify-center overflow-hidden shrink-0">
            {item.image ? (
              <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
            ) : (
              <UtensilsCrossed size={18} className="text-gray-300 dark:text-gray-500" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-heading dark:text-white truncate">{item.name}</p>
            {item.description && (
              <p className="text-xs text-subtle dark:text-gray-400 truncate">{item.description}</p>
            )}
          </div>
          <button onClick={onClose} className="p-1 text-subtle dark:text-gray-400 hover:text-heading dark:hover:text-white shrink-0">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {variants.length > 0 && (
            <div>
              <p className="text-xs font-medium text-subtle dark:text-gray-400 mb-1.5">Portion</p>
              <div className="flex flex-wrap gap-1.5">
                {variants.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setVariantIdx(i)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${i === variantIdx ? "bg-coral text-white border-coral" : "border-card-border dark:border-gray-600 text-heading dark:text-white"}`}
                  >
                    {v.name} · {formatCurrency(v.price)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {addOns.length > 0 && (
            <div>
              <p className="text-xs font-medium text-subtle dark:text-gray-400 mb-1.5">Add-ons <span className="font-normal">(optional)</span></p>
              <div className="grid grid-cols-2 gap-1.5">
                {addOns.map((a, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleAddon(i)}
                    className={`px-2.5 py-1.5 text-xs rounded-lg border text-left transition-colors truncate ${ticked.has(i) ? "border-coral bg-red-50/60 dark:bg-gray-800 text-heading dark:text-white font-medium" : "border-card-border dark:border-gray-600 text-heading dark:text-gray-300"}`}
                  >
                    + {a.name} · {formatCurrency(a.price)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 p-3.5 border-t border-card-border dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="w-8 h-8 flex items-center justify-center rounded-md bg-gray-100 dark:bg-gray-700 text-heading dark:text-white">
              <Minus size={15} />
            </button>
            <span className="text-sm font-semibold w-5 text-center dark:text-white">{quantity}</span>
            <button onClick={() => setQuantity((q) => q + 1)} className="w-8 h-8 flex items-center justify-center rounded-md bg-coral text-white">
              <Plus size={15} />
            </button>
          </div>
          <button onClick={handleAdd} className="flex-1 flex items-center justify-between px-4 py-2.5 bg-coral text-white text-sm font-semibold rounded-lg hover:bg-coral-hover transition-colors">
            <span>Add</span>
            <span>{formatCurrency(total)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
