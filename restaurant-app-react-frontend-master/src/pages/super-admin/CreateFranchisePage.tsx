import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Eye, EyeOff, Loader2, Upload } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { franchiseApi } from "@/lib/api";
import { handleImageUpload } from "@/lib/upload";

const fieldClass = "w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-white text-heading";

function errorDetail(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
}

export default function CreateFranchisePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [logo, setLogo] = useState("");
  const [uploading, setUploading] = useState(false);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState(true);

  const handleLogoChange = async (file: File | undefined): Promise<void> => {
    const url = await handleImageUpload(file, setUploading);
    if (url) setLogo(url);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      franchiseApi.create({
        name: name.trim(),
        owner_name: ownerName.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        logo: logo || undefined,
        admin_username: adminUsername.trim(),
        admin_password: adminPassword,
        status,
      }),
    onSuccess: (franchise) => {
      queryClient.invalidateQueries({ queryKey: ["franchises"] });
      toast.success(`${franchise.name} created`);
      navigate("/admin/franchises");
    },
    onError: (err) => toast.error(errorDetail(err, "Failed to create franchise")),
  });

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!name.trim() || !adminUsername.trim() || !adminPassword) {
      toast.error("Franchise name, admin username and password are required");
      return;
    }
    if (adminPassword.length < 8) {
      toast.error("Admin password must be at least 8 characters");
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="mx-auto space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Franchises", path: "/admin/franchises" }, { label: "Create Franchise" }]} />
      <form onSubmit={submit} className="bg-white rounded-xl border border-card-border p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Franchise name *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Owner name</label>
            <input type="text" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Phone</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={fieldClass} />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Optional" className={fieldClass} />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-heading mb-1.5">Address</label>
          <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} className={fieldClass} />
        </div>

        <div>
          <label className="block text-sm font-medium text-heading mb-1.5">Logo</label>
          <div className="flex items-center gap-3">
            {logo ? (
              <img src={logo} alt="Franchise logo" className="w-14 h-14 rounded-xl object-cover border border-card-border shrink-0" />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-muted-bg border border-card-border flex items-center justify-center shrink-0">
                <Building2 size={20} className="text-subtle" />
              </div>
            )}
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" />
              <span className="text-sm text-subtle">{uploading ? "Uploading..." : logo ? "Change logo" : "Upload logo"}</span>
              <input type="file" accept="image/*" onChange={(e) => handleLogoChange(e.target.files?.[0])} className="hidden" disabled={uploading} />
            </label>
            {logo && (
              <button type="button" onClick={() => setLogo("")} className="text-xs text-coral hover:underline">Remove</button>
            )}
          </div>
        </div>

        <div className="border-t border-card-border pt-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-heading">Franchise admin login</h2>
            <p className="text-xs text-subtle mt-1">These credentials are used to log in to the franchise workspace.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Admin username *</label>
              <input type="text" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} className={fieldClass} />
            </div>
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Admin password *</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  minLength={8}
                  className={`${fieldClass} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-heading">
          <input type="checkbox" checked={status} onChange={(e) => setStatus(e.target.checked)} className="w-4 h-4" />
          Active (franchise admin can log in)
        </label>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/admin/franchises"
            className="flex-1 flex items-center justify-center px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border text-heading hover:bg-muted-bg transition-colors"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={createMutation.isPending || uploading}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
          >
            {(createMutation.isPending || uploading) && <Loader2 size={15} className="animate-spin" />}
            {createMutation.isPending ? "Creating..." : uploading ? "Uploading..." : "Create Franchise"}
          </button>
        </div>
      </form>
    </div>
  );
}
