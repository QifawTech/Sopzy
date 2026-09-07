import { useState } from "react";
import { Loader2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { useCreateStaff } from "@/lib/queries";
import type { StaffRole } from "@/types";

interface StaffFormDialogProps {
  onClose: () => void;
}

export function StaffFormDialog({ onClose }: StaffFormDialogProps) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("captain");
  const [showPassword, setShowPassword] = useState(false);
  const createStaff = useCreateStaff();

  const isSaving = createStaff.isPending;
  const canSave = name.trim().length >= 2 && username.trim().length >= 3 && password.length >= 8 && !isSaving;

  const handleSave = async (): Promise<void> => {
    if (!canSave) return;
    try {
      await createStaff.mutateAsync({ username: username.trim(), password, name: name.trim(), role });
      toast.success(`${name.trim()} added`);
      onClose();
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to add staff member";
      toast.error(message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/50" onClick={() => !isSaving && onClose()} />
      <div className="relative bg-white rounded-xl shadow-lg p-6 w-full max-w-sm mx-4">
        <h3 className="text-lg font-semibold text-heading">New Staff Member</h3>
        <p className="mt-1 text-sm text-subtle">Create a captain or kitchen (KOT) login for your store.</p>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="w-full px-3 py-2 text-sm bg-muted-bg rounded-lg border border-card-border focus:outline-none focus:ring-2 focus:ring-coral"
            >
              <option value="captain">Captain (POS)</option>
              <option value="kot">KOT (Kitchen)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-heading mb-1">Name</label>
            <input
              type="text"
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. John"
              className="w-full px-3 py-2 text-sm bg-muted-bg rounded-lg border border-card-border focus:outline-none focus:ring-2 focus:ring-coral"
            />
            <p className="text-xs text-subtle mt-1">At least 2 characters.</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-heading mb-1">Username</label>
            <input
              type="text"
              value={username}
              autoFocus
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. captain1"
              className="w-full px-3 py-2 text-sm bg-muted-bg rounded-lg border border-card-border focus:outline-none focus:ring-2 focus:ring-coral"
            />
            <p className="text-xs text-subtle mt-1">At least 3 characters.</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-heading mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSave()}
                placeholder="At least 8 characters"
                className="w-full px-3 py-2 pr-10 text-sm bg-muted-bg rounded-lg border border-card-border focus:outline-none focus:ring-2 focus:ring-coral"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-heading transition-colors"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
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
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
