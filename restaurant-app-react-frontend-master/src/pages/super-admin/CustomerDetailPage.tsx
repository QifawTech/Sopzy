import { useNavigate, useParams } from "react-router-dom";
import { Loader2, MapPin, Phone, User, Wallet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { adminCustomerApi } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Order } from "@/types";

export default function CustomerDetailPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-customer", customerId],
    queryFn: () => adminCustomerApi.getById(customerId!),
    enabled: !!customerId,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-12 text-subtle">
        <p>Customer not found.</p>
        <button onClick={() => navigate("/admin/customers")} className="mt-2 text-coral underline">
          Back to list
        </button>
      </div>
    );
  }

  const { profile, addresses, orders, wallet_balance } = data;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[
        { label: "Admin", to: "/admin" },
        { label: "Customers", to: "/admin/customers" },
        { label: profile.name || profile.username },
      ]} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-card-border p-6 space-y-3">
            <h2 className="text-base font-semibold text-heading">Profile</h2>
            <div className="flex items-center gap-3">
              {profile.profile_image ? (
                <img src={profile.profile_image} alt={profile.name || profile.username} className="w-14 h-14 rounded-full object-cover" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-muted-bg flex items-center justify-center shrink-0">
                  <span className="text-xl font-bold text-subtle">{(profile.name || profile.username).charAt(0).toUpperCase()}</span>
                </div>
              )}
              <div className="min-w-0">
                <p className="text-base font-semibold text-heading truncate">{profile.name || profile.username}</p>
                <p className="text-xs text-subtle">{profile.email}</p>
              </div>
            </div>
            <InfoRow icon={<User size={14} />} label="Name" value={profile.name || "-"} />
            <InfoRow icon={<User size={14} />} label="Username" value={profile.username} />
            <InfoRow icon={<Phone size={14} />} label="Phone" value={profile.phone || "-"} />
            <InfoRow icon={<User size={14} />} label="Email" value={profile.email} />
            <InfoRow icon={<Wallet size={14} />} label="Wallet" value={formatCurrency(wallet_balance)} />
          </div>

          <div className="bg-white rounded-xl border border-card-border p-6 space-y-3">
            <h2 className="text-base font-semibold text-heading">Addresses ({addresses.length})</h2>
            {addresses.length === 0 && <p className="text-sm text-subtle">No saved addresses</p>}
            {addresses.map((a) => (
              <div key={a.id} className="flex items-start gap-2 border-b border-card-border last:border-0 pb-2 last:pb-0">
                <MapPin size={14} className="text-subtle shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-heading capitalize">{a.label}</p>
                  <p className="text-xs text-subtle truncate">{a.address}</p>
                  {a.phone && <p className="text-xs text-subtle">{a.phone}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border">
              <h3 className="text-sm font-semibold text-heading">Orders ({orders.length})</h3>
            </div>
            {orders.length === 0 ? (
              <p className="text-sm text-subtle text-center py-8">No orders yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-card-border">
                      <th className="text-left text-xs font-medium text-subtle px-5 py-3">Order</th>
                      <th className="text-left text-xs font-medium text-subtle px-5 py-3">Date</th>
                      <th className="text-left text-xs font-medium text-subtle px-5 py-3">Total</th>
                      <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o: Order) => (
                      <tr
                        key={o._id || o.order_id}
                        onClick={() => navigate(`/admin/orders/${o.order_id || o._id}`)}
                        className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3 text-sm font-medium text-heading">{o.order_id}</td>
                        <td className="px-5 py-3 text-sm text-subtle">{o.created_at ? formatDate(o.created_at) : "-"}</td>
                        <td className="px-5 py-3 text-sm font-medium text-heading">{formatCurrency(o.order_total)}</td>
                        <td className="px-5 py-3 text-sm text-subtle capitalize">{o.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2 text-subtle shrink-0">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <span className="text-sm font-medium text-heading text-right">{value}</span>
    </div>
  );
}
