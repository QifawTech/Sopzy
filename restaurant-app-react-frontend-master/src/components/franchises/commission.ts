import type { FranchiseCommissionSlab, FranchiseCommissionType, Store } from "@/types";

export interface CommissionValue {
  franchise_id: string;
  franchise_commission_type: FranchiseCommissionType;
  franchise_commission_percent: number;
  franchise_commission_slabs: FranchiseCommissionSlab[];
}

export const DEFAULT_COMMISSION_SLABS: FranchiseCommissionSlab[] = [
  { min_amount: 0, max_amount: 100000, percent: 2 },
  { min_amount: 100000, max_amount: 500000, percent: 3 },
  { min_amount: 500000, max_amount: null, percent: 4 },
];

export const EMPTY_COMMISSION_VALUE: CommissionValue = {
  franchise_id: "",
  franchise_commission_type: "fixed",
  franchise_commission_percent: 0,
  franchise_commission_slabs: [],
};

export function commissionValueFromStore(store?: Partial<Store> | null): CommissionValue {
  return {
    franchise_id: store?.franchise_id ?? "",
    franchise_commission_type: store?.franchise_commission_type ?? "fixed",
    franchise_commission_percent: Number(store?.franchise_commission_percent ?? 0),
    franchise_commission_slabs: (store?.franchise_commission_slabs ?? []).map((s) => ({ ...s })),
  };
}

export function validateCommissionValue(value: CommissionValue): string | null {
  if (!value.franchise_id) return null;
  if (value.franchise_commission_type === "fixed") {
    if (
      !Number.isFinite(value.franchise_commission_percent) ||
      value.franchise_commission_percent < 0 ||
      value.franchise_commission_percent > 100
    ) {
      return "Commission percent must be between 0 and 100";
    }
    return null;
  }
  if (!value.franchise_commission_slabs.length) {
    return "Add at least one commission slab";
  }
  const slabs = [...value.franchise_commission_slabs].sort((a, b) => a.min_amount - b.min_amount);
  if (slabs[0].min_amount !== 0) return "First commission slab must start from 0";
  for (let i = 0; i < slabs.length; i += 1) {
    const slab = slabs[i];
    if (!Number.isFinite(slab.min_amount) || slab.min_amount < 0) {
      return "Slab min amount must be 0 or more";
    }
    if (!Number.isFinite(slab.percent) || slab.percent < 0 || slab.percent > 100) {
      return "Slab percent must be between 0 and 100";
    }
    const isLast = i === slabs.length - 1;
    if (isLast) {
      if (slab.max_amount !== null) {
        return "Last commission slab must have no upper limit";
      }
    } else {
      if (slab.max_amount === null) {
        return "Only the last commission slab can have no upper limit";
      }
      if (!Number.isFinite(slab.max_amount) || slab.max_amount <= slab.min_amount) {
        return "Each slab max must be greater than its min";
      }
      if (slabs[i + 1].min_amount < slab.max_amount) {
        return "Commission slabs cannot overlap";
      }
    }
  }
  return null;
}

export function commissionPayload(value: CommissionValue): Pick<
  Store,
  | "franchise_id"
  | "franchise_commission_type"
  | "franchise_commission_percent"
  | "franchise_commission_slabs"
> {
  if (!value.franchise_id) {
    return {
      franchise_id: null,
      franchise_commission_type: null,
      franchise_commission_percent: 0,
      franchise_commission_slabs: [],
    };
  }
  if (value.franchise_commission_type === "slab") {
    const slabs = [...value.franchise_commission_slabs]
      .sort((a, b) => a.min_amount - b.min_amount)
      .map((s) => ({
        min_amount: Number(s.min_amount) || 0,
        max_amount: s.max_amount === null ? null : Number(s.max_amount),
        percent: Number(s.percent) || 0,
      }));
    return {
      franchise_id: value.franchise_id,
      franchise_commission_type: "slab",
      franchise_commission_percent: 0,
      franchise_commission_slabs: slabs,
    };
  }
  return {
    franchise_id: value.franchise_id,
    franchise_commission_type: "fixed",
    franchise_commission_percent: Number(value.franchise_commission_percent) || 0,
    franchise_commission_slabs: [],
  };
}
