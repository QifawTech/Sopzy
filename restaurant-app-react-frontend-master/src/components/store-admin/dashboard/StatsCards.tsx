import { ClipboardList, IndianRupee, TrendingUp } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { DashboardSummary } from "@/types";

interface StatsCardsProps {
  summary: DashboardSummary | null;
  isLoading: boolean;
}

export function StatsCards({ summary, isLoading }: StatsCardsProps) {
  const cards = [
    { label: "Orders", value: isLoading ? "..." : String(summary?.orders_count ?? 0), icon: <ClipboardList size={20} />, color: "bg-coral-light text-coral" },
    { label: "Sales", value: isLoading ? "..." : formatCurrency(summary?.total_sales ?? 0), icon: <IndianRupee size={20} />, color: "bg-green-50 text-green-600" },
    { label: "Avg Order Value", value: isLoading ? "..." : formatCurrency(summary?.average_order_value ?? 0), icon: <TrendingUp size={20} />, color: "bg-purple-50 text-purple-600" },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {cards.map((stat) => (
        <div key={stat.label} className="bg-white rounded-xl border border-card-border p-5 hover:border-gray-300 transition-colors">
          <div className="flex items-center gap-4">
            <div className={`p-2.5 rounded-lg shrink-0 ${stat.color}`}>
              {stat.icon}
            </div>
            <div>
              <p className="text-sm text-subtle">{stat.label}</p>
              <p className="text-xl font-bold text-heading">{stat.value}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
