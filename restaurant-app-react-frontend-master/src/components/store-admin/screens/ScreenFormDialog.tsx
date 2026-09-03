import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCreateTheatreScreen, useUpdateTheatreScreen } from "@/lib/queries";
import type { TheatreScreen } from "@/types";

interface ScreenFormDialogProps {
  storeId: string;
  screen: TheatreScreen | null;
  onClose: () => void;
}

export function ScreenFormDialog({ storeId, screen, onClose }: ScreenFormDialogProps) {
  const [name, setName] = useState(screen?.name ?? "");
  const createScreen = useCreateTheatreScreen();
  const updateScreen = useUpdateTheatreScreen();

  const isEditing = !!screen;
  const isSaving = createScreen.isPending || updateScreen.isPending;
  const canSave = name.trim() !== "" && !isSaving;

  const handleSave = async (): Promise<void> => {
    const trimmed = name.trim();
    if (!trimmed || isSaving) return;
    try {
      if (isEditing) {
        await updateScreen.mutateAsync({ screenId: screen._id, data: { name: trimmed } });
        toast.success(`${trimmed} updated`);
      } else {
        await createScreen.mutateAsync({ storeId, data: { name: trimmed } });
        toast.success(`${trimmed} added`);
      }
      onClose();
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        `Failed to ${isEditing ? "update" : "add"} screen`;
      toast.error(message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/50" onClick={() => !isSaving && onClose()} />
      <div className="relative bg-white rounded-xl shadow-lg p-6 w-full max-w-sm mx-4">
        <h3 className="text-lg font-semibold text-heading">{isEditing ? "Edit Screen" : "New Screen"}</h3>
        <p className="mt-1 text-sm text-subtle">Configure a screen customers can select for seat delivery.</p>

        <div className="mt-4">
          <label className="block text-sm font-medium text-heading mb-1">Screen Name</label>
          <input
            type="text"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
            placeholder="e.g. Screen 1"
            className="w-full px-3 py-2 text-sm bg-muted-bg rounded-lg border border-card-border focus:outline-none focus:ring-2 focus:ring-coral"
          />
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!canSave}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-coral text-white hover:bg-coral-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving && <Loader2 size={14} className="animate-spin" />}
            {isEditing ? "Save" : "Add"}
          </button>
        </div>
      </div>
    </div>
  );
}
