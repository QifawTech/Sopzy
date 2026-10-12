import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { Pencil, Loader2, Eye, EyeOff } from "lucide-react";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { toast } from "sonner";
import { storeApi } from "@/lib/api";
import { StorePinMap } from "@/components/super-admin/stores/StorePinMap";
import type { Store, StoreType, StoreSubscriptionResponse } from "@/types";

export default function ViewStorePage() {
  const { id } = useParams<{ id: string }>();
  const [store, setStore] = useState<Store | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<Partial<Store>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [subscription, setSubscription] = useState<StoreSubscriptionResponse | null>(null);
  const [credentials, setCredentials] = useState<{ admin_username: string; admin_password: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loadingCreds, setLoadingCreds] = useState(false);

  const fetchCredentials = async (): Promise<void> => {
    if (!id) return;
    setLoadingCreds(true);
    try {
      const creds = await storeApi.getCredentials(id);
      setCredentials(creds);
    } catch {
      setCredentials(null);
    } finally {
      setLoadingCreds(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    Promise.all([
      storeApi.getByIdSuperAdmin(id),
      storeApi.getSubscription(id).catch(() => null),
    ])
      .then(([storeData, subData]) => {
        setStore(storeData);
        setEditData(storeData);
        if (subData) setSubscription(subData);
      })
      .catch(() => setStore(null))
      .finally(() => setIsLoading(false));
  }, [id]);

  const handleSave = async (): Promise<void> => {
    if (!id || !store) return;
    setIsSaving(true);
    try {
      await storeApi.updateSuperAdmin(id, editData);
      const refreshed = await storeApi.getByIdSuperAdmin(id);
      setStore(refreshed);
      setEditData(refreshed);
      setIsEditing(false);
      toast.success("Store updated");
    } catch {
      toast.error("Failed to update");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <div className="flex items-center justify-center py-12"><Loader2 size={24} className="animate-spin text-heading" /></div>;
  if (!store) return <div className="text-center py-12 text-subtle">Store not found</div>;

  const fields: { label: string; key: keyof Store; type?: string }[] = [
    { label: "Name", key: "name" },
    { label: "Email", key: "email", type: "email" },
    { label: "Phone", key: "phone", type: "tel" },
    { label: "Type", key: "type" },
    { label: "GSTIN", key: "gstin" },
    { label: "FSSAI Number", key: "fssai_number" },
    { label: "Address", key: "address" },
  ];

  return (
    <div className="mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Breadcrumb items={[{ label: "Admin" }, { label: "Stores", path: "/admin/stores" }, { label: store.name }]} />
        {!isEditing && (
          <button onClick={() => setIsEditing(true)} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
            <Pencil size={16} /> Edit
          </button>
        )}
      </div>

      <div className="flex items-center gap-4">
        {store.logo && <img src={store.logo} alt={store.name} className="w-16 h-16 rounded-xl object-cover border border-card-border" />}
        <div>
          <h1 className="text-2xl font-semibold text-heading">{store.name}</h1>
          <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${store.status ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
            {store.status ? "Active" : "Inactive"}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-card-border p-6">
        {isEditing ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {fields.map((f) => (
                <div key={f.key}>
                  <label className="block text-sm font-medium text-heading mb-1.5">{f.label}</label>
                  {f.key === "type" ? (
                    <select value={String(editData[f.key] || "")} onChange={(e) => setEditData((p) => ({ ...p, [f.key]: e.target.value as StoreType }))} className="w-full px-3 py-2.5 text-sm">
                      <option value="restaurant">Restaurant</option>
                      <option value="tea_shop">Tea Shop</option>
                      <option value="cafe">Cafe</option>
                      <option value="theatre">Theatre</option>
                    </select>
                  ) : f.key === "address" ? (
                    <textarea value={String(editData[f.key] || "")} onChange={(e) => setEditData((p) => ({ ...p, [f.key]: e.target.value }))} rows={2} className="w-full px-3 py-2.5 text-sm" />
                  ) : (
                    <input type={f.type || "text"} value={String(editData[f.key] || "")} onChange={(e) => setEditData((p) => ({ ...p, [f.key]: e.target.value }))} className="w-full px-3 py-2.5 text-sm" />
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="vs-status" checked={editData.status ?? true} onChange={(e) => setEditData((p) => ({ ...p, status: e.target.checked }))} className="w-4 h-4" />
              <label htmlFor="vs-status" className="text-sm text-heading">Active</label>
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="vs-allow-delete" checked={!!editData.allow_order_delete} onChange={(e) => setEditData((p) => ({ ...p, allow_order_delete: e.target.checked }))} className="w-4 h-4" />
              <label htmlFor="vs-allow-delete" className="text-sm text-heading">Allow order delete (store sees delete icon)</label>
            </div>
            <div>
              <label htmlFor="vs-mid" className="block text-sm font-medium text-heading mb-1.5">PhonePe MID (sandbox: test MID)</label>
              <input id="vs-mid" type="text" value={editData.phonepe_mid ?? ""} onChange={(e) => setEditData((p) => ({ ...p, phonepe_mid: e.target.value }))} placeholder="TSPQIFAWUAT" className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading" />
            </div>
            <div>
              <label className="block text-sm font-medium text-heading mb-1.5">Shop location pin (delivery distance measured from here)</label>
              <StorePinMap
                lat={editData.lat ?? null}
                lng={editData.lng ?? null}
                onChange={(la, ln) => setEditData((p) => ({ ...p, lat: la, lng: ln }))}
              />
            </div>
            <div className="flex gap-3">
              <button onClick={handleSave} disabled={isSaving} className="flex items-center gap-2 px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : null}
                {isSaving ? "Saving..." : "Save"}
              </button>
              <button onClick={() => { setIsEditing(false); setEditData(store); }} className="px-4 py-2 border border-card-border text-sm font-medium rounded-lg hover:bg-muted-bg">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fields.map((f) => (
              <div key={f.key}>
                <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">{f.label}</p>
                <p className="text-sm text-heading">{String(store[f.key] || "-")}</p>
              </div>
            ))}
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Location pin</p>
              <p className="text-sm text-heading">
                {store.lat != null && store.lng != null ? `${store.lat.toFixed(5)}, ${store.lng.toFixed(5)}` : "No pin — fee uses base only"}
              </p>
            </div>
          </div>
        )}
      </div>

      {subscription?.subscribed && (
        <div className="bg-white rounded-xl border border-card-border p-6">
          <h2 className="text-base font-semibold text-heading mb-4">Subscription</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Plan</p>
              <p className="text-sm text-heading capitalize">{subscription.plan_slug || "-"}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Billing Cycle</p>
              <p className="text-sm text-heading capitalize">{subscription.billing_cycle || "-"}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Status</p>
              <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${subscription.status === "active" || subscription.status === "trial" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                {subscription.status || "-"}
              </span>
            </div>
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Expires</p>
              <p className="text-sm text-heading">{subscription.expires_at ? new Date(subscription.expires_at).toLocaleDateString() : "-"}</p>
            </div>
          </div>
        </div>
      )}

      {(store.store_url || store.qr_code) && (
        <div className="bg-white rounded-xl border border-card-border p-6 text-center space-y-4">
          {store.store_url && (
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-1">Store URL</p>
              <a href={store.store_url} target="_blank" rel="noopener noreferrer" className="text-sm text-heading hover:opacity-80 font-medium break-all transition-opacity">
                {store.store_url}
              </a>
            </div>
          )}
          {store.qr_code && (
            <div>
              <p className="text-xs font-medium text-subtle uppercase tracking-wider mb-3">QR Code</p>
              <img src={store.qr_code} alt="QR Code" className="w-48 h-48 mx-auto" />
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-xl border border-card-border p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-heading">Admin Credentials</h2>
          {!credentials && (
            <button
              onClick={fetchCredentials}
              disabled={loadingCreds}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-heading text-white rounded-lg hover:bg-heading/90 disabled:opacity-50 transition-colors"
            >
              {loadingCreds ? <Loader2 size={12} className="animate-spin" /> : null}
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
          <p className="text-sm text-subtle">Click "Show Credentials" to view the store admin password.</p>
        )}
      </div>
    </div>
  );
}
