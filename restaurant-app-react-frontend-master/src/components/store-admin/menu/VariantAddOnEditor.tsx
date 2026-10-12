import { Plus, X } from "lucide-react";
import type { MenuItemVariant, MenuItemAddOn } from "@/types";

interface Row {
  name: string;
  price: string;
}

interface VariantAddOnEditorProps {
  variants: Row[];
  addOns: Row[];
  onVariantsChange: (rows: Row[]) => void;
  onAddOnsChange: (rows: Row[]) => void;
}

function OptionList({ title, hint, rows, onChange }: {
  title: string;
  hint: string;
  rows: Row[];
  onChange: (rows: Row[]) => void;
}) {
  const setRow = (index: number, patch: Partial<Row>): void => {
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };
  return (
    <div>
      <label className="block text-sm font-medium text-heading mb-1">{title} <span className="font-normal text-subtle">(optional)</span></label>
      <p className="text-xs text-subtle mb-2">{hint}</p>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="text"
              value={row.name}
              onChange={(e) => setRow(i, { name: e.target.value })}
              placeholder="Name"
              className="flex-1 min-w-0 px-3 py-2 text-sm"
            />
            <input
              type="number"
              value={row.price}
              onChange={(e) => setRow(i, { price: e.target.value })}
              placeholder="Price"
              min="0"
              step="1"
              className="w-24 px-3 py-2 text-sm"
            />
            <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="p-2 text-subtle hover:text-danger" aria-label="Remove">
              <X size={16} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange([...rows, { name: "", price: "" }])}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors"
        >
          <Plus size={14} /> Add {title === "Variants" ? "variant" : "add-on"}
        </button>
      </div>
    </div>
  );
}

export function VariantAddOnEditor({ variants, addOns, onVariantsChange, onAddOnsChange }: VariantAddOnEditorProps) {
  return (
    <div className="space-y-4">
      <OptionList
        title="Variants"
        hint="Different portion or size of the same item, each with its own price. Leave empty to sell at base price."
        rows={variants}
        onChange={onVariantsChange}
      />
      <OptionList
        title="Add-ons"
        hint="Optional extras the customer can add. Leave empty for none."
        rows={addOns}
        onChange={onAddOnsChange}
      />
    </div>
  );
}

export function toVariants(rows: Row[]): MenuItemVariant[] {
  return rows
    .filter((r) => r.name.trim() && r.price !== "")
    .map((r) => ({ name: r.name.trim(), price: Number(r.price) }));
}

export function toAddOns(rows: Row[]): MenuItemAddOn[] {
  return rows
    .filter((r) => r.name.trim() && r.price !== "")
    .map((r) => ({ name: r.name.trim(), price: Number(r.price) }));
}

export function toRows(items?: { name: string; price: number }[]): Row[] {
  return (items ?? []).map((i) => ({ name: i.name, price: String(i.price) }));
}
