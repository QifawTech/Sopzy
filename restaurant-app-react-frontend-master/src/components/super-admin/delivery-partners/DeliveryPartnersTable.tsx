import { Eye, CheckCircle, XCircle, User } from "lucide-react";
import type { DeliveryPartner } from "@/types";

interface DeliveryPartnersTableProps {
  partners: DeliveryPartner[];
  onView: (partner: DeliveryPartner) => void;
}

export function DeliveryPartnersTable({ partners, onView }: DeliveryPartnersTableProps) {
  if (partners.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-card-border p-8 text-center text-subtle">
        No delivery partners registered yet.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-card-border overflow-hidden">
      <table className="w-full">
        <thead className="bg-muted-bg border-b border-card-border">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Profile</th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Name</th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Phone</th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Email</th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Vehicle</th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Status</th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Approved</th>
            <th className="px-4 py-3 text-left text-xs font-semibold text-subtle uppercase">Registered</th>
            <th className="px-4 py-3 text-right text-xs font-semibold text-subtle uppercase">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-card-border">
          {partners.map((partner) => (
            <tr key={partner.id} className="hover:bg-muted-bg transition-colors">
              <td className="px-4 py-3">
                {partner.profile_image ? (
                  <img
                    src={partner.profile_image}
                    alt={partner.name}
                    className="w-10 h-10 rounded-full object-cover border border-card-border"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-muted-bg border border-card-border flex items-center justify-center">
                    <User size={18} className="text-subtle" />
                  </div>
                )}
              </td>
              <td className="px-4 py-3 text-sm font-medium text-heading">{partner.name}</td>
              <td className="px-4 py-3 text-sm text-subtle">{partner.phone}</td>
              <td className="px-4 py-3 text-sm text-subtle">{partner.email}</td>
              <td className="px-4 py-3 text-sm text-heading capitalize">{partner.vehicle_type || "-"}</td>
              <td className="px-4 py-3">
                {partner.is_active ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-green-50 text-green-700">
                    <CheckCircle size={12} /> Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-700">
                    <XCircle size={12} /> Inactive
                  </span>
                )}
              </td>
              <td className="px-4 py-3">
                {partner.is_approved ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-green-50 text-green-700">
                    <CheckCircle size={12} /> Approved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-yellow-50 text-yellow-700">
                    Pending
                  </span>
                )}
              </td>
              <td className="px-4 py-3 text-sm text-subtle">
                {partner.created_at ? new Date(partner.created_at).toLocaleDateString() : "-"}
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  onClick={() => onView(partner)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-heading border border-card-border rounded-lg hover:bg-white transition-colors"
                >
                  <Eye size={14} /> View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
