import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { franchiseAdminApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { useFranchiseStore } from "./franchiseStoreContext";
import { franchiseErrorMessage } from "./helpers";

const roleLabel: Record<string, string> = {
  captain: "Captain",
  kot: "KOT",
};

export default function StaffPage() {
  const store = useFranchiseStore();
  const isRestaurant = store.type === "restaurant" || store.type === "cafe";

  const { data, isLoading, error } = useQuery({
    queryKey: ["franchise-admin", "staff", store._id],
    queryFn: () => franchiseAdminApi.getStaff(store._id),
    enabled: isRestaurant,
  });

  if (!isRestaurant) {
    return (
      <div className="rounded-xl border border-card-border bg-white p-8 text-center text-sm text-subtle">
        Staff is available for restaurant and cafe stores only.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  const staff = data ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-heading">Staff</h1>
        <p className="text-sm text-subtle mt-1">Captain (POS) and kitchen (KOT) logins for {store.name}.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {franchiseErrorMessage(error, "Could not load staff.")}
        </div>
      )}

      <div className="bg-white rounded-xl border border-card-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Name</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Username</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Role</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((member) => (
                <tr key={member.id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                  <td className="px-5 py-3.5 text-sm font-medium text-heading">{member.name || "Not added"}</td>
                  <td className="px-5 py-3.5 text-sm text-subtle">{member.username}</td>
                  <td className="px-5 py-3.5">
                    <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-muted-bg text-heading">
                      {roleLabel[member.role] || member.role}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${member.is_active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                      {member.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-subtle whitespace-nowrap">
                    {member.created_at ? formatDate(member.created_at) : "-"}
                  </td>
                </tr>
              ))}
              {staff.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-subtle text-sm">No staff found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
