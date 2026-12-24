import { useState, useEffect } from "react";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { storeApi } from "@/lib/api";
import { STORE_FEATURES, STORE_FEATURE_DEFAULTS, storeFeatureFlags } from "@/lib/storeFeatures";
import type { StoreFeatureKey } from "@/lib/storeFeatures";
import { StorePinMap } from "@/components/super-admin/stores/StorePinMap";
import { CommissionFields } from "@/components/franchises/CommissionFields";
import {
  commissionPayload,
  commissionValueFromStore,
  validateCommissionValue,
  type CommissionValue,
} from "@/components/franchises/commission";
import type { Store, StoreType } from "@/types";

interface EditStoreDialogProps {
  isOpen: boolean;
  store: Store | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditStoreDialog({ isOpen, store, onClose, onSuccess }: EditStoreDialogProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [fssaiNumber, setFssaiNumber] = useState("");
  const [type, setType] = useState<StoreType>("restaurant");
  const [status, setStatus] = useState(true);
  const [posEnabled, setPosEnabled] = useState(true);
  const [allowDelete, setAllowDelete] = useState(false);
  const [showInApp, setShowInApp] = useState<boolean | null>(null);
  const [features, setFeatures] = useState<Record<StoreFeatureKey, boolean>>({ ...STORE_FEATURE_DEFAULTS });
  const [mid, setMid] = useState("");
  const [address, setAddress] = useState("");
  const [shopLat, setShopLat] = useState<number | null>(null);
  const [shopLng, setShopLng] = useState<number | null>(null);
  const [commission, setCommission] = useState<CommissionValue>({ ...commissionValueFromStore(null) });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (store) {
      setName(store.name);
      setEmail(store.email ?? "");
      setPhone(store.phone);
      setGstin(store.gstin ?? "");
      setFssaiNumber(store.fssai_number ?? "");
      setType(store.type);
      setStatus(store.status);
      setPosEnabled(store.pos_enabled !== false);
      setAllowDelete(!!store.allow_order_delete);
      setShowInApp(store.show_in_app ?? null);
      setFeatures(storeFeatureFlags(store));
      setMid(store.phonepe_mid ?? "");
      setAddress(store.address);
      setShopLat(store.lat ?? null);
      setShopLng(store.lng ?? null);
      setCommission(commissionValueFromStore(store));
    }
  }, [store]);

  if (!isOpen || !store) return null;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const commissionError = validateCommissionValue(commission);
    if (commissionError) {
      toast.error(commissionError);
      return;
    }
    setIsLoading(true);
    try {
      await storeApi.updateSuperAdmin(store._id, { name, email, phone, gstin, fssai_number: fssaiNumber, type, status, pos_enabled: posEnabled, address, lat: shopLat, lng: shopLng, allow_order_delete: allowDelete, phonepe_mid: mid.trim() || null, show_in_app: showInApp, ...features, ...commissionPayload(commission) });
      toast.success("Store updated successfully");
      onSuccess();
      onClose();
    } catch (err) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(typeof msg === "string" ? msg : "Failed to update store");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-heading">Edit Store</h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Phone</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">GSTIN</label>
            <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="Optional" maxLength={15} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">FSSAI Number</label>
            <input type="text" value={fssaiNumber} onChange={(e) => setFssaiNumber(e.target.value)} placeholder="Optional" maxLength={14} className="w-full px-3 py-2.5 text-sm" />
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
          <div className="flex items-center gap-2">
            <input type="checkbox" id="store-status" checked={status} onChange={(e) => setStatus(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="store-status" className="text-sm text-heading">Active</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="store-pos-enabled" checked={posEnabled} onChange={(e) => setPosEnabled(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="store-pos-enabled" className="text-sm text-heading">POS enabled (uncheck for food-app-only store)</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="store-allow-delete" checked={allowDelete} onChange={(e) => setAllowDelete(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="store-allow-delete" className="text-sm text-heading">Allow order delete (store sees delete icon)</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="store-show-in-app" checked={showInApp ?? (type === "restaurant" || type === "cafe")} onChange={(e) => setShowInApp(e.target.checked)} className="w-4 h-4" />
            <label htmlFor="store-show-in-app" className="text-sm text-heading">Show in customer app</label>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-heading">Store sidebar modules</p>
            {STORE_FEATURES.map((f) => (
              <div key={f.key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id={`store-feature-${f.key}`}
                  checked={features[f.key]}
                  onChange={(e) => setFeatures((p) => ({ ...p, [f.key]: e.target.checked }))}
                  className="w-4 h-4"
                />
                <label htmlFor={`store-feature-${f.key}`} className="text-sm text-heading">{f.label}</label>
              </div>
            ))}
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">PhonePe MID (sandbox: test MID)</label>
            <input type="text" value={mid} onChange={(e) => setMid(e.target.value)} placeholder="TSPQIFAWUAT" className="w-full px-3 py-2.5 text-sm" />
          </div>
          <CommissionFields value={commission} onChange={setCommission} />
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Address</label>
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} className="w-full px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-heading mb-1.5">Shop location pin</label>
            <StorePinMap lat={shopLat} lng={shopLng} onChange={(la, ln) => { setShopLat(la); setShopLng(ln); }} />
          </div>
          <button type="submit" disabled={isLoading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>
    </div>
  );
}
