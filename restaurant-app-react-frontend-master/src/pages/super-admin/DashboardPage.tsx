import { ShoppingCart, IndianRupee, Users, Store } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";

const stats = [
  { label: "Total Orders", value: "152", icon: <ShoppingCart size={20} />, color: "bg-blue-50 text-blue-600" },
  { label: "Revenue", value: "Rs. 2,100", icon: <IndianRupee size={20} />, color: "bg-green-50 text-green-600" },
  { label: "Customers", value: "284", icon: <Users size={20} />, color: "bg-purple-50 text-purple-600" },
  { label: "Active Stores", value: "12", icon: <Store size={20} />, color: "bg-orange-50 text-orange-600" },
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Dashboard" }]} />
      <h1 className="text-2xl font-semibold text-heading">Dashboard</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border border-card-border p-5">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${stat.color}`}>{stat.icon}</div>
              <div>
                <p className="text-sm text-subtle">{stat.label}</p>
                <p className="text-xl font-bold text-heading">{stat.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
