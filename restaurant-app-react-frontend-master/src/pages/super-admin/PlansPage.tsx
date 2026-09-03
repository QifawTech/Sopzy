import { useState } from "react";
import { Plus, Loader2, Sparkles } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { Pagination } from "@/components/shared/Pagination";
import { usePlans, useSeedPlans, useDeletePlan, DEFAULT_PAGE_SIZE } from "@/lib/queries";
import { PlansTable } from "@/components/super-admin/plans/PlansTable";
import { EditPlanDialog } from "@/components/super-admin/plans/EditPlanDialog";
import type { SubscriptionPlan } from "@/types";

export default function PlansPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [editPlan, setEditPlan] = useState<SubscriptionPlan | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const queryClient = useQueryClient();
  const { data, isLoading } = usePlans(page, pageSize);
  const seedPlans = useSeedPlans();
  const deletePlan = useDeletePlan();

  const plans = data?.items ?? [];
  const total = data?.total ?? 0;

  const handleMutationSuccess = (): void => {
    queryClient.invalidateQueries({ queryKey: ["plans"] });
  };

  const handleSeed = (): void => {
    seedPlans.mutate(undefined, {
      onSuccess: (data) => {
        toast.success(`Seeded ${data.count} default plans`);
      },
      onError: () => {
        toast.error("Failed to seed plans");
      },
    });
  };

  const handleDelete = (planId: string): void => {
    if (!confirm("Are you sure you want to delete this plan?")) return;
    deletePlan.mutate(planId, {
      onSuccess: () => toast.success("Plan deleted"),
      onError: () => toast.error("Failed to delete plan"),
    });
  };

  if (isLoading && plans.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Plans" }]} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-heading">Subscription Plans</h1>
        <div className="flex items-center gap-2">
          {plans.length === 0 && (
            <button
              onClick={handleSeed}
              disabled={seedPlans.isPending}
              className="flex items-center gap-2 px-4 py-2.5 bg-gray-100 text-heading text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
            >
              <Sparkles size={16} /> Seed Defaults
            </button>
          )}
          <button
            onClick={() => setIsCreating(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors"
          >
            <Plus size={16} /> Create Plan
          </button>
        </div>
      </div>
      <PlansTable plans={plans} onEdit={setEditPlan} onDelete={handleDelete} />
      <Pagination
        page={page}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
      <EditPlanDialog
        isOpen={!!editPlan || isCreating}
        plan={editPlan}
        onClose={() => {
          setEditPlan(null);
          setIsCreating(false);
        }}
        onSuccess={handleMutationSuccess}
      />
    </div>
  );
}
