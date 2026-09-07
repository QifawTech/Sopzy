import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { StaffTable } from "@/components/store-admin/staff/StaffTable";
import { StaffFormDialog } from "@/components/store-admin/staff/StaffFormDialog";
import { useStoreStaff } from "@/lib/queries";

function getStoreType(): string | null {
  try {
    const raw = localStorage.getItem("store");
    return raw ? JSON.parse(raw)?.type ?? null : null;
  } catch {
    return null;
  }
}

export default function StaffPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const isRestaurant = getStoreType() === "restaurant" || getStoreType() === "cafe";
  const { data, isLoading } = useStoreStaff();

  const staff = data ?? [];

  if (!isRestaurant) {
    return (
      <div className="space-y-6">
        <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Staff" }]} />
        <div className="text-center py-12 text-subtle text-sm">
          Staff management is available for restaurant stores.
        </div>
      </div>
    );
  }

  if (isLoading && staff.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Staff" }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Staff</h1>
          <p className="text-sm text-subtle mt-1">
            Create captain (POS) and kitchen (KOT) logins for your store.
          </p>
        </div>
        <button
          onClick={() => setDialogOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors"
        >
          <Plus size={16} /> New Staff
        </button>
      </div>
      <StaffTable staff={staff} />

      {dialogOpen && <StaffFormDialog onClose={() => setDialogOpen(false)} />}
    </div>
  );
}
