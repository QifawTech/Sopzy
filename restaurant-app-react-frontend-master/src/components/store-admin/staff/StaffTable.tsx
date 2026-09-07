import { useState } from "react";
import { Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useUpdateStaff, useDeleteStaff } from "@/lib/queries";
import type { StaffUser } from "@/types";

interface StaffTableProps {
  staff: StaffUser[];
}

const roleLabel: Record<StaffUser["role"], string> = {
  captain: "Captain",
  kot: "KOT",
};

export function StaffTable({ staff }: StaffTableProps) {
  const [deleteTarget, setDeleteTarget] = useState<StaffUser | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const updateStaff = useUpdateStaff();
  const deleteStaff = useDeleteStaff();

  const toggleStatus = async (member: StaffUser): Promise<void> => {
    setTogglingIds((prev) => new Set(prev).add(member.id));
    try {
      await updateStaff.mutateAsync({ staffId: member.id, data: { is_active: !member.is_active } });
      toast.success(`${member.username} ${member.is_active ? "deactivated" : "activated"}`);
    } catch {
      toast.error("Failed to update status");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(member.id);
        return next;
      });
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    try {
      await deleteStaff.mutateAsync(deleteTarget.id);
      toast.success(`${deleteTarget.username} removed`);
      setDeleteTarget(null);
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to remove staff member";
      toast.error(message);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-card-border">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Name</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Username</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Role</th>
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((member) => (
              <tr key={member.id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5 text-sm font-medium text-heading">{member.name || "Not added"}</td>
                <td className="px-5 py-3.5 text-sm text-subtle">{member.username}</td>
                <td className="px-5 py-3.5">
                  <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-muted-bg text-heading">
                    {roleLabel[member.role]}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleStatus(member)}
                      disabled={togglingIds.has(member.id)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                        member.is_active ? "bg-green-500" : "bg-gray-300"
                      }`}
                      aria-label={`${member.is_active ? "Deactivate" : "Activate"} ${member.username}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out translate-y-0.5 ${
                          member.is_active ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                    <span className={`text-xs font-medium ${member.is_active ? "text-green-700" : "text-red-700"}`}>
                      {member.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => setDeleteTarget(member)}
                      className="p-1.5 text-subtle hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      title="Remove"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {staff.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-subtle text-sm">
                  No staff yet. Add a captain or KOT login to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/50" onClick={() => !deleteStaff.isPending && setDeleteTarget(null)} />
          <div className="relative bg-white rounded-xl shadow-lg p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-semibold text-heading">Remove Staff</h3>
            <p className="mt-2 text-sm text-subtle">
              Are you sure you want to remove{" "}
              <span className="font-medium text-heading">{deleteTarget.username}</span>? This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleteStaff.isPending}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors disabled:opacity-50"
              >
                Back
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteStaff.isPending}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleteStaff.isPending && <Loader2 size={14} className="animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
