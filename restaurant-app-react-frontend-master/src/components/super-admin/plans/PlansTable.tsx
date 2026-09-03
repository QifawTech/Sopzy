import { Pencil, Trash2 } from "lucide-react";
import type { SubscriptionPlan } from "@/types";

interface PlansTableProps {
  plans: SubscriptionPlan[];
  onEdit: (plan: SubscriptionPlan) => void;
  onDelete: (planId: string) => void;
}

export function PlansTable({ plans, onEdit, onDelete }: PlansTableProps) {
  const formatPrice = (plan: SubscriptionPlan): string => {
    if (plan.is_custom_pricing) return "Custom";
    return `Rs. ${plan.monthly_price.toLocaleString()}`;
  };

  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Name</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Slug</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Monthly Price</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Highlighted</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => (
              <tr
                key={plan._id}
                className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors"
              >
                <td className="px-5 py-3.5 text-sm text-subtle">{plan.display_order}</td>
                <td className="px-5 py-3.5 text-sm font-medium text-heading">{plan.name}</td>
                <td className="px-5 py-3.5 text-sm text-subtle font-mono">{plan.slug}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{formatPrice(plan)}</td>
                <td className="px-5 py-3.5">
                  <span
                    className={`px-2.5 py-1 text-xs font-medium rounded-full ${
                      plan.is_active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
                    }`}
                  >
                    {plan.is_active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  {plan.highlighted && (
                    <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-50 text-blue-700">
                      Popular
                    </span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => onEdit(plan)}
                      className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => onDelete(plan._id)}
                      className="p-1.5 text-subtle hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {plans.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-subtle text-sm">
                  No plans found. Use &quot;Seed Defaults&quot; to create the initial plans.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
