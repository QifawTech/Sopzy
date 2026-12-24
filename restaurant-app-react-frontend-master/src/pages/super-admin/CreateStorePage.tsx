import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Upload, Eye, EyeOff, Loader2 } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { toast } from "sonner";
import { handleImageUpload } from "@/lib/upload";
import { storeApi } from "@/lib/api";
import { usePlans } from "@/lib/queries";
import { StorePinMap } from "@/components/super-admin/stores/StorePinMap";
import { CommissionFields } from "@/components/franchises/CommissionFields";
import {
  EMPTY_COMMISSION_VALUE,
  commissionPayload,
  validateCommissionValue,
  type CommissionValue,
} from "@/components/franchises/commission";
import type { StoreType } from "@/types";

export default function CreateStorePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetFranchiseId = searchParams.get("franchise_id") ?? "";
  const [name, setName] = useState("");
  const [commission, setCommission] = useState<CommissionValue>({
    ...EMPTY_COMMISSION_VALUE,
    franchise_id: presetFranchiseId,
  });
  const [type, setType] = useState<StoreType>("restaurant");
  const [posEnabled, setPosEnabled] = useState(true);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [fssaiNumber, setFssaiNumber] = useState("");
  const [address, setAddress] = useState("");
  const [shopLat, setShopLat] = useState<number | null>(null);
  const [shopLng, setShopLng] = useState<number | null>(null);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [logoBase64, setLogoBase64] = useState("");
  const [planSlug, setPlanSlug] = useState("basic");
  const [billingCycle, setBillingCycle] = useState("monthly");
  const [menuFile, setMenuFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { data: plansData } = usePlans(1, 50);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleImageUpload(file, setUploading);
    if (url) setLogoBase64(url);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name || !phone || !address || !adminUsername || !adminPassword) {
      toast.error("Please fill all required fields");
      return;
    }
    if (adminPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    const commissionError = validateCommissionValue(commission);
    if (commissionError) {
      toast.error(commissionError);
      return;
    }
    setIsLoading(true);
    try {
      const store = await storeApi.create({ name, type, email, phone, gstin, fssai_number: fssaiNumber, address, admin_username: adminUsername, admin_password: adminPassword, pos_enabled: posEnabled, logo: logoBase64 || undefined, lat: shopLat, lng: shopLng, subscription: { plan_slug: planSlug, billing_cycle: billingCycle }, ...commissionPayload(commission) });
      if (menuFile) {
        try {
          const imported = await storeApi.importMenuFile(store.id, menuFile);
          toast.success(`Store created. ${imported.results.items_imported} menu items imported`);
        } catch {
          toast.error("Store created, but the menu file could not be imported. You can import it later from Menu Items.");
        }
      } else {
        toast.success("Store created successfully");
      }
      navigate("/admin/stores");
    } catch (err) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(typeof msg === "string" ? msg : "Failed to create store");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Stores", path: "/admin/stores" }, { label: "Create Store" }]} />
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-card-border p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Store Name *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as StoreType)} className="w-full px-3 py-2.5 text-sm">
              <option value="restaurant">Restaurant</option>
              <option value="tea_shop">Tea Shop</option>
              <option value="cafe">Cafe</option>
              <option value="theatre">Theatre</option>
              <option value="food_court">Food Court</option>
            </select>
          </div>
          <div className="flex items-center gap-2 md:col-span-2">
            <input type="checkbox" id="create-store-pos" checked={posEnabled} onChange={(e) => setPosEnabled(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="create-store-pos" className="text-sm text-heading">POS enabled (uncheck for food-app-only store)</label>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Optional" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Phone *</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">GSTIN</label>
            <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="Optional" maxLength={15} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">FSSAI Number</label>
            <input type="text" value={fssaiNumber} onChange={(e) => setFssaiNumber(e.target.value)} placeholder="14-digit FSSAI license (optional)" maxLength={14} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Plan</label>
            <select value={planSlug} onChange={(e) => setPlanSlug(e.target.value)} className="w-full px-3 py-2.5 text-sm">
              {plansData?.items.map((plan) => (
                <option key={plan._id} value={plan.slug}>{plan.name}</option>
              ))}
              {!plansData && <option value="basic">Basic</option>}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Billing Cycle</label>
            <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value)} className="w-full px-3 py-2.5 text-sm">
              <option value="monthly">Monthly</option>
              <option value="annually">Annually</option>
            </select>
          </div>
        </div>
        <CommissionFields value={commission} onChange={setCommission} />
        <div>
          <label className="block text-sm font-medium text-heading mb-1.5">Address *</label>
          <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} className="w-full px-3 py-2.5 text-sm" />
        </div>
        <div>
          <label className="block text-sm font-medium text-heading mb-1.5">Shop location pin (delivery distance measured from here)</label>
          <StorePinMap lat={shopLat} lng={shopLng} onChange={(la, ln) => { setShopLat(la); setShopLng(ln); }} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Admin Username *</label>
            <input type="text" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Admin Password *</label>
            <div className="relative">
              <input type={showPassword ? "text" : "password"} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Min 8 characters" minLength={8} className="w-full px-3 py-2.5 text-sm pr-10" />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Logo</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" /><span className="text-sm text-subtle">{logoBase64 ? "Change" : "Upload"}</span>
              <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
            </label>
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Menu File</label>
            <label className="flex items-center gap-2 px-3 py-2.5 border border-card-border rounded-lg cursor-pointer hover:bg-muted-bg">
              <Upload size={16} className="text-subtle" /><span className="text-sm text-subtle truncate">{menuFile ? menuFile.name : "Upload"}</span>
              <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => setMenuFile(e.target.files?.[0] || null)} className="hidden" />
            </label>
          </div>
        </div>
        <button type="submit" disabled={isLoading || uploading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
          {isLoading ? "Creating..." : "Create Store"}
        </button>
      </form>
    </div>
  );
}
