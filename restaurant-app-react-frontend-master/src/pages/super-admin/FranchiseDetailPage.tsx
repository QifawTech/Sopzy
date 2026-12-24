import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Building2, Eye, EyeOff, Loader2, Pencil, Plus, Store as StoreIcon, Trash2, Upload } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { franchiseApi } from "@/lib/api";
import { handleImageUpload } from "@/lib/upload";
import type { FranchiseStore, FranchiseUpdatePayload } from "@/types";

function errorDetail(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
}

function commissionLabel(store: FranchiseStore): string {
  if (!store.franchise_id) return "—";
  if (store.franchise_commission_type === "slab") {
    const slabs = store.franchise_commission_slabs ?? [];
    if (!slabs.length) return "Slabs not set";
    return `Slab ${slabs.length} · ${slabs[0].percent}%–${slabs[slabs.length - 1].percent}%`;
  }
  return `Fixed ${store.franchise_commission_percent ?? 0}% per order`;
}

export default function FranchiseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isEditing, setIsEditing] = useState(false);
  const [edit, setEdit] = useState<FranchiseUpdatePayload>({});
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [credentials, setCredentials] = useState<{ admin_username: string; admin_password: string } | null>(null);
  const [loadingCreds, setLoadingCreds] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const { data: franchise, isLoading } = useQuery({
    queryKey: ["franchise", id],
    queryFn: () => franchiseApi.get(id!),
    enabled: !!id,
  });

  useEffect(() => {
    if (!franchise) return;
    setEdit({
      name: franchise.name,
      owner_name: franchise.owner_name ?? "",
      phone: franchise.phone ?? "",
      email: franchise.email ?? "",
      address: franchise.address ?? "",
      logo: franchise.logo ?? "",
      status: franchise.status,
    });
  }, [franchise]);

  if (isLoading) {
    return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  }
  if (!franchise || !id) {
    return (
      <div className="text-center py-12 text-subtle">
        <p>Franchise not found.</p>
        <Link to="/admin/franchises" className="mt-2 inline-block text-coral hover:underline">Back to franchises</Link>
      </div>
    );
  }

  const refresh = (): void => {
    queryClient.invalidateQueries({ queryKey: ["franchise", id] });
    queryClient.invalidateQueries({ queryKey: ["franchises"] });
  };

  const handleLogoChange = async (file: File | undefined): Promise<void> => {
    const url = await handleImageUpload(file, setUploadingLogo);
    if (url) setEdit((prev) => ({ ...prev, logo: url }));
  };

  const handleSave = async (): Promise<void> => {
    if (!edit.name?.trim()) {
      toast.error("Franchise name is required");
      return;
    }
    setIsSaving(true);
    try {
      await franchiseApi.update(id, {
        name: edit.name.trim(),
        owner_name: edit.owner_name?.trim() || null,
        phone: edit.phone?.trim() || null,
        email: edit.email?.trim() || null,
        address: edit.address?.trim() || null,
        logo: edit.logo?.trim() || null,
        status: edit.status,
      });
      refresh();
      setIsEditing(false);
      toast.success("Franchise updated");
    } catch (err) {
      toast.error(errorDetail(err, "Failed to update franchise"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!confirm(`Delete franchise "${franchise.name}"? This also removes its admin login.`)) return;
    setIsDeleting(true);
    try {
      await franchiseApi.delete(id);
      queryClient.invalidateQueries({ queryKey: ["franchises"] });
      toast.success("Franchise deleted");
      navigate("/admin/franchises");
    } catch (err) {
      toast.error(errorDetail(err, "Failed to delete franchise"));
    } finally {
      setIsDeleting(false);
    }
  };

  const fetchCredentials = async (): Promise<void> => {
    setLoadingCreds(true);
    try {
      setCredentials(await franchiseApi.getCredentials(id));
    } catch (err) {
      toast.error(errorDetail(err, "Failed to load credentials"));
    } finally {
      setLoadingCreds(false);
    }
  };

  const handleResetPassword = async (): Promise<void> => {
    if (newPassword.length < 8 || newPassword.length > 128) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setIsResetting(true);
    try {
      await franchiseApi.resetAdminPassword(id, newPassword);
      setCredentials((prev) => (prev ? { ...prev, admin_password: newPassword } : prev));
      setNewPassword("");
      toast.success("Franchise admin password reset");
    } catch (err) {
      toast.error(errorDetail(err, "Failed to reset password"));
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Franchises", path: "/admin/franchises" }, { label: franchise.name }]} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          {franchise.logo ? (
            <img
              src={franchise.logo}
              alt={franchise.name}
              className="w-14 h-14 rounded-xl object-cover border border-card-border shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-muted-bg flex items-center justify-center shrink-0">
              <Building2 size={22} className="text-subtle" />
            </div>
          )}
          <div>
            <h1 className="text-2xl font-semibold text-heading">{franchise.name}</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${franchise.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                {franchise.status ? "Active" : "Inactive"}
              </span>
              <span className="text-sm text-subtle">{franchise.stores.length} store{franchise.stores.length === 1 ? "" : "s"}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/admin/franchise-commissions?franchise_id=${franchise.id}`} className="px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors">
            Commissions
          </Link>
          {!isEditing && (
            <button onClick={() => setIsEditing(true)} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
              <Pencil size={15} /> Edit
            </button>
          )}
          <button onClick={handleDelete} disabled={isDeleting} className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50 transition-colors">
            {isDeleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-card-border p-6">
        {isEditing ? (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-heading">Franchise details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">Franchise name *</label>
                <input type="text" value={edit.name ?? ""} onChange={(e) => setEdit((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-white text-heading" />
              </div>
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">Owner name</label>
                <input type="text" value={edit.owner_name ?? ""} onChange={(e) => setEdit((p) => ({ ...p, owner_name: e.target.value }))} className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-white text-heading" />
              </div>
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">Phone</label>
                <input type="tel" value={edit.phone ?? ""} onChange={(e) => setEdit((p) => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-white text-heading" />
              </div>
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">Email</label>
                <input type="email" value={edit.email ?? ""} onChange={(e) => setEdit((p) => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-white text-heading" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Address</label>
              <textarea value={edit.address ?? ""} onChange={(e) => setEdit((p) => ({ ...p, address: e.target.value }))} rows={2} className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-white text-heading" />
            </div>
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Logo</label>
              <div className="flex items-center gap-3">
                {edit.logo ? (
                  <img src={edit.logo} alt="Franchise logo" className="w-14 h-14 rounded-xl object-cover border border-card-border shrink-0" />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-muted-bg border border-card-border flex items-center justify-center shrink-0">
                    <Building2 size={20} className="text-subtle" />
                  </div>
                )}
                <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
                  <Upload size={16} className="text-subtle" />
                  <span className="text-sm text-subtle">{uploadingLogo ? "Uploading..." : edit.logo ? "Change logo" : "Upload logo"}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleLogoChange(e.target.files?.[0])} className="hidden" disabled={uploadingLogo} />
                </label>
                {edit.logo && (
                  <button type="button" onClick={() => setEdit((p) => ({ ...p, logo: "" }))} className="text-xs text-coral hover:underline">Remove</button>
                )}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-heading">
              <input type="checkbox" checked={edit.status ?? true} onChange={(e) => setEdit((p) => ({ ...p, status: e.target.checked }))} className="w-4 h-4" />
              Active (franchise admin can log in)
            </label>
            <div className="flex gap-3">
              <button onClick={handleSave} disabled={isSaving || uploadingLogo} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
                {(isSaving || uploadingLogo) && <Loader2 size={15} className="animate-spin" />}
                {isSaving ? "Saving..." : uploadingLogo ? "Uploading..." : "Save"}
              </button>
              <button
                onClick={() => {
                  setIsEditing(false);
                  setEdit({
                    name: franchise.name,
                    owner_name: franchise.owner_name ?? "",
                    phone: franchise.phone ?? "",
                    email: franchise.email ?? "",
                    address: franchise.address ?? "",
                    logo: franchise.logo ?? "",
                    status: franchise.status,
                  });
                }}
                className="px-4 py-2 border border-card-border text-sm font-medium rounded-lg hover:bg-muted-bg"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Franchise name</p>
              <p className="text-sm text-heading">{franchise.name}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Owner name</p>
              <p className="text-sm text-heading">{franchise.owner_name || "-"}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Phone</p>
              <p className="text-sm text-heading">{franchise.phone || "-"}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Email</p>
              <p className="text-sm text-heading">{franchise.email || "-"}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Address</p>
              <p className="text-sm text-heading">{franchise.address || "-"}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Admin username</p>
              <p className="text-sm text-heading">{franchise.admin_username}</p>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-card-border">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-card-border">
          <div>
            <h2 className="text-base font-semibold text-heading">Stores</h2>
            <p className="text-xs text-subtle mt-0.5">Stores owned by this franchise.</p>
          </div>
          <Link to={`/admin/store/create?franchise_id=${franchise.id}`} className="flex items-center gap-2 px-4 py-2 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
            <Plus size={15} /> Create Store
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Store</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Phone</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Type</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Commission</th>
                <th className="text-left text-xs font-medium text-subtle px-5 py-3">Status</th>
                <th className="text-right text-xs font-medium text-subtle px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {franchise.stores.map((store) => (
                <tr key={store._id} className="border-b border-card-border last:border-0 hover:bg-muted-bg transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      {store.logo ? (
                        <img
                          src={store.logo}
                          alt={store.name}
                          className="w-9 h-9 rounded-lg object-cover border border-card-border shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-muted-bg flex items-center justify-center shrink-0">
                          <StoreIcon size={16} className="text-subtle" />
                        </div>
                      )}
                      <span className="text-sm font-medium text-heading">{store.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-subtle">{store.phone || "-"}</td>
                  <td className="px-5 py-3.5 text-sm text-subtle capitalize">{store.type.replace("_", " ")}</td>
                  <td className="px-5 py-3.5 text-sm text-subtle">{commissionLabel(store)}</td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${store.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                      {store.status ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link to={`/admin/store/${store._id}`} className="p-1.5 text-subtle hover:text-heading hover:bg-gray-100 rounded-md transition-colors inline-flex" title="View store">
                      <Eye size={16} />
                    </Link>
                  </td>
                </tr>
              ))}
              {franchise.stores.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-subtle text-sm">
                    No stores under this franchise yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-card-border p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-heading">Franchise Admin Credentials</h2>
          {!credentials && (
            <button
              onClick={fetchCredentials}
              disabled={loadingCreds}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-heading text-white rounded-lg hover:bg-heading/90 disabled:opacity-50 transition-colors"
            >
              {loadingCreds && <Loader2 size={12} className="animate-spin" />}
              {loadingCreds ? "Loading..." : "Show Credentials"}
            </button>
          )}
        </div>
        {credentials ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Username</p>
              <p className="text-sm text-heading font-medium">{credentials.admin_username}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Password</p>
              <div className="flex items-center gap-2">
                <p className="text-sm text-heading font-medium">
                  {showPassword ? credentials.admin_password : "•".repeat(Math.min(credentials.admin_password.length, 12))}
                </p>
                <button onClick={() => setShowPassword(!showPassword)} className="text-subtle hover:text-heading">
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-subtle">Click "Show Credentials" to view the franchise admin password.</p>
        )}
        <div className="mt-4 pt-4 border-t border-card-border space-y-2">
          <p className="text-sm font-medium text-heading">Reset admin password</p>
          <p className="text-xs text-subtle">Updates the actual login password and the saved credentials above.</p>
          <div className="flex flex-col sm:flex-row gap-2 max-w-md">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 characters)"
              maxLength={128}
              className="flex-1 px-3 py-2.5 text-sm rounded-lg border border-card-border"
            />
            <button
              type="button"
              onClick={handleResetPassword}
              disabled={isResetting || newPassword.length < 8}
              className="px-4 py-2.5 text-sm font-medium bg-coral text-white rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
            >
              {isResetting ? "Saving..." : "Reset Password"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
