import { useState } from "react";
import { Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useUpdateTheatreScreen, useDeleteTheatreScreen } from "@/lib/queries";
import type { TheatreScreen } from "@/types";

interface ScreensTableProps {
  screens: TheatreScreen[];
  onEdit: (screen: TheatreScreen) => void;
}

export function ScreensTable({ screens, onEdit }: ScreensTableProps) {
  const [deleteTarget, setDeleteTarget] = useState<TheatreScreen | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const updateScreen = useUpdateTheatreScreen();
  const deleteScreen = useDeleteTheatreScreen();

  const toggleStatus = async (screen: TheatreScreen): Promise<void> => {
    setTogglingIds((prev) => new Set(prev).add(screen._id));
    try {
      await updateScreen.mutateAsync({ screenId: screen._id, data: { status: !screen.status } });
      toast.success(`${screen.name} ${screen.status ? "deactivated" : "activated"}`);
    } catch {
      toast.error("Failed to update status");
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(screen._id);
        return next;
      });
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    try {
      await deleteScreen.mutateAsync(deleteTarget._id);
      toast.success(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to delete screen";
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
              <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
              <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {screens.map((screen) => (
              <tr key={screen._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                <td className="px-5 py-3.5 text-sm font-medium text-heading">{screen.name}</td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleStatus(screen)}
                      disabled={togglingIds.has(screen._id)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                        screen.status ? "bg-green-500" : "bg-gray-300"
                      }`}
                      aria-label={`${screen.status ? "Deactivate" : "Activate"} ${screen.name}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out translate-y-0.5 ${
                          screen.status ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                    <span className={`text-xs font-medium ${screen.status ? "text-green-700" : "text-red-700"}`}>
                      {screen.status ? "Active" : "Inactive"}
                    </span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => onEdit(screen)}
                      className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors"
                      title="Edit"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(screen)}
                      className="p-1.5 text-subtle hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {screens.length === 0 && (
              <tr>
                <td colSpan={3} className="px-5 py-8 text-center text-subtle text-sm">
                  No screens yet. Add your first screen for seat delivery.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/50" onClick={() => !deleteScreen.isPending && setDeleteTarget(null)} />
          <div className="relative bg-white rounded-xl shadow-lg p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-semibold text-heading">Delete Screen</h3>
            <p className="mt-2 text-sm text-subtle">
              Are you sure you want to delete{" "}
              <span className="font-medium text-heading">{deleteTarget.name}</span>? This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleteScreen.isPending}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors disabled:opacity-50"
              >
                Back
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteScreen.isPending}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleteScreen.isPending && <Loader2 size={14} className="animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
