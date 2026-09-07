import { useState, useEffect } from "react";
import { ShoppingCart, IndianRupee, Users, Store, Bike } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { dashboardApi } from "@/lib/api";

interface Overview {
  orders_count: number;
  total_sales: number;
  total_stores: number;
  active_stores: number;
  total_customers: number;
  total_delivery_partners: number;
}

const stats = [
  { label: "Total Orders", key: "orders_count" as keyof Overview, icon: <ShoppingCart size={20} />, color: "bg-blue-50 text-blue-600" },
  { label: "Revenue", key: "total_sales" as keyof Overview, icon: <IndianRupee size={20} />, color: "bg-green-50 text-green-600", prefix: "Rs. " },
  { label: "Customers", key: "total_customers" as keyof Overview, icon: <Users size={20} />, color: "bg-purple-50 text-purple-600" },
  { label: "Active Stores", key: "active_stores" as keyof Overview, icon: <Store size={20} />, color: "bg-orange-50 text-orange-600" },
  { label: "Delivery Partners", key: "total_delivery_partners" as keyof Overview, icon: <Bike size={20} />, color: "bg-teal-50 text-teal-600" },
];

export default function DashboardPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    dashboardApi.getSuperAdminOverview()
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Dashboard" }]} />
      <h1 className="text-2xl font-semibold text-heading">Dashboard</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border border-card-border p-5">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${stat.color}`}>{stat.icon}</div>
              <div>
                <p className="text-sm text-subtle">{stat.label}</p>
                {isLoading ? (
                  <div className="h-7 w-16 bg-gray-200 animate-pulse rounded mt-0.5" />
                ) : (
                  <p className="text-xl font-bold text-heading">
                    {(stat as { prefix?: string }).prefix || ""}
                    {(data?.[stat.key] ?? 0).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
