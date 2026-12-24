import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { franchiseApi } from "@/lib/api";
import type { Franchise, FranchiseCommissionSlab, FranchiseCommissionType } from "@/types";
import { DEFAULT_COMMISSION_SLABS, type CommissionValue } from "./commission";

interface CommissionFieldsProps {
  value: CommissionValue;
  onChange: (next: CommissionValue) => void;
}

export function CommissionFields({ value, onChange }: CommissionFieldsProps) {
  const [franchises, setFranchises] = useState<Franchise[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    franchiseApi
      .list({ limit: 100 })
      .then((res) => setFranchises(res.items))
      .catch(() => setFranchises([]))
      .finally(() => setLoading(false));
  }, []);

  const selectedFranchise = franchises.find((f) => f.id === value.franchise_id);
  const updateSlab = (index: number, patch: Partial<FranchiseCommissionSlab>): void => {
    onChange({
      ...value,
      franchise_commission_slabs: value.franchise_commission_slabs.map((slab, idx) =>
        idx === index ? { ...slab, ...patch } : slab,
      ),
    });
  };
  const removeSlab = (index: number): void => {
    onChange({
      ...value,
      franchise_commission_slabs: value.franchise_commission_slabs.filter((_, idx) => idx !== index),
    });
  };
  const addSlab = (): void => {
    const slabs = value.franchise_commission_slabs;
    const last = slabs[slabs.length - 1];
    const nextMin = last?.max_amount ?? (last ? last.min_amount + 100000 : 0);
    const next = [...slabs];
    if (next.length > 0 && next[next.length - 1].max_amount === null) {
      next[next.length - 1] = { ...next[next.length - 1], max_amount: nextMin };
    }
    next.push({ min_amount: nextMin, max_amount: null, percent: 0 });
    onChange({ ...value, franchise_commission_slabs: next });
  };

  return (
    <div className="space-y-4 rounded-lg border border-card-border p-4">
      <div>
        <label className="block text-sm font-medium text-heading mb-1.5">Store ownership</label>
        <select
          value={value.franchise_id}
          onChange={(e) => onChange({ ...value, franchise_id: e.target.value })}
          className="w-full px-3 py-2.5 text-sm"
          disabled={loading}
        >
          <option value="">Independent store</option>
          {franchises.map((franchise) => (
            <option key={franchise.id} value={franchise.id}>
              {franchise.name}{franchise.status ? "" : " (Inactive)"}
            </option>
          ))}
          {value.franchise_id && !selectedFranchise && (
            <option value={value.franchise_id}>Selected franchise</option>
          )}
        </select>
        <div className="flex items-center justify-between mt-1.5">
          <p className="text-xs text-subtle">Choose which franchise owns this store.</p>
          <Link to="/admin/franchises" className="text-xs text-coral hover:underline">Manage franchises</Link>
        </div>
        {loading && (
          <p className="text-xs text-subtle mt-1 flex items-center gap-1">
            <Loader2 size={12} className="animate-spin" /> Loading franchises...
          </p>
        )}
      </div>

      {value.franchise_id && (
        <div className="space-y-4 border-t border-card-border pt-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Franchise commission type</label>
            <select
              value={value.franchise_commission_type}
              onChange={(e) => {
                const nextType = e.target.value as FranchiseCommissionType;
                onChange({
                  ...value,
                  franchise_commission_type: nextType,
                  franchise_commission_slabs:
                    nextType === "slab" && value.franchise_commission_slabs.length === 0
                      ? DEFAULT_COMMISSION_SLABS.map((s) => ({ ...s }))
                      : value.franchise_commission_slabs,
                });
              }}
              className="w-full px-3 py-2.5 text-sm"
            >
              <option value="fixed">Fixed % per order</option>
              <option value="slab">Monthly slabs</option>
            </select>
          </div>

          {value.franchise_commission_type === "fixed" ? (
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Commission % per order</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={value.franchise_commission_percent}
                onChange={(e) => onChange({ ...value, franchise_commission_percent: e.target.value === "" ? 0 : Number(e.target.value) })}
                className="w-full px-3 py-2.5 text-sm"
              />
              <p className="text-xs text-subtle mt-1">Applied to each order's net food sales (excluding GST, delivery fee and gateway fee).</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-heading">Monthly net food sales slabs</label>
                <button type="button" onClick={addSlab} className="flex items-center gap-1 text-xs font-medium text-coral hover:underline">
                  <Plus size={13} /> Add slab
                </button>
              </div>
              <p className="text-xs text-subtle">First slab starts at 0. The last slab must stay open-ended. One slab rate applies to the whole month.</p>
              {value.franchise_commission_slabs.map((slab, index) => (
                <div key={index} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={slab.min_amount}
                    onChange={(e) => updateSlab(index, { min_amount: e.target.value === "" ? 0 : Number(e.target.value) })}
                    placeholder="From"
                    className="w-full px-2.5 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={slab.max_amount ?? ""}
                    onChange={(e) => updateSlab(index, { max_amount: e.target.value === "" ? null : Number(e.target.value) })}
                    placeholder={index === value.franchise_commission_slabs.length - 1 ? "No limit" : "Up to"}
                    className="w-full px-2.5 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={slab.percent}
                    onChange={(e) => updateSlab(index, { percent: e.target.value === "" ? 0 : Number(e.target.value) })}
                    placeholder="%"
                    className="w-full px-2.5 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeSlab(index)}
                    className="p-2 text-subtle hover:text-danger"
                    title="Remove slab"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              {value.franchise_commission_slabs.length === 0 && (
                <p className="text-xs text-subtle">No slabs yet. Add one to continue.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
