import { useState, useEffect } from "react";
import { Loader2, Upload, CreditCard, User, Store as StoreIcon, Eye, EyeOff, Crown, Printer, Unplug, CheckCircle2, AlertCircle, Receipt, MapPin, LocateFixed } from "lucide-react";
import QRCode from "qrcode";

// QR always matches this screen. Laptop on localhost still prints the Wi-Fi
// address, so the phone on the same Wi-Fi can scan. Production prints itself.
function shopLink(slug: string): string {
  const origin = window.location.origin;
  try {
    const host = new URL(origin).hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      const domain = (import.meta.env.VITE_APP_DOMAIN as string) || "";
      if (domain) return `http://${domain}/shop/${slug}`;
    }
  } catch {
    // broken origin: fall through
  }
  return `${origin}/shop/${slug}`;
}
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { toast } from "sonner";
import { handleImageUpload } from "@/lib/upload";
import { storeApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { StorePinMap } from "@/components/super-admin/stores/StorePinMap";
import {
  isWebSerialSupported,
  connectSerial,
  disconnectSerial,
  reconnectSerial,
  isWebBluetoothSupported,
  connectBluetooth,
  disconnectBluetooth,
  reconnectBluetooth,
  printReceipt,
  getPrinterWidth,
  setPrinterWidth,
  getConnectionMode,
  setConnectionMode,
} from "@/lib/printer";
import type { ConnectionMode } from "@/lib/printer";
import { buildEscPosReceipt, buildHtmlReceipt } from "@/lib/receipt";
import type { Store, PaymentConfigUpdate, StoreSubscriptionResponse } from "@/types";

const EDITABLE_KEYS = new Set(["name", "phone", "address"]);

const CHARGE_STORE_TYPES = new Set([
  "theatre",
  "restaurant",
  "cafe",
  "tea_shop",
  "food_court",
]);

function canConfigureCharges(store: Store): boolean {
  return !store.food_court_id && CHARGE_STORE_TYPES.has(store.type);
}

type Tab = "profile" | "charges" | "payment" | "subscription" | "printer" | "location";

const DEFAULT_PAYMENT_CONFIG: PaymentConfigUpdate = {
  payment_gateway: "phonepe",
  phonepe_client_id: "",
  phonepe_client_secret: "",
  phonepe_client_version: 1,
  phonepe_env: "SANDBOX",
  phonepe_callback_username: "",
  phonepe_callback_password: "",
};

export default function AccountPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const [store, setStore] = useState<Store | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("profile");

  const [editData, setEditData] = useState<Partial<Store>>({});
  const [logoPreview, setLogoPreview] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigUpdate>(DEFAULT_PAYMENT_CONFIG);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [showCallbackPassword, setShowCallbackPassword] = useState(false);
  const [subscription, setSubscription] = useState<StoreSubscriptionResponse | null>(null);

  const [serialConnected, setSerialConnected] = useState(false);
  const [btConnected, setBtConnected] = useState(false);
  const [qrUrl, setQrUrl] = useState("");

  useEffect(() => {
    if (!store) return;
    const slug = store.store_id || store._id;
    // Restaurant scan means dine-in: straight to menu, table goes in the cart.
    const link = shopLink(slug) + (store.type === "restaurant" ? "?scan=1" : "");
    QRCode.toDataURL(link, { width: 400, margin: 2 })
      .then(setQrUrl)
      .catch(() => setQrUrl(""));
  }, [store]);
  const [printerLoading, setPrinterLoading] = useState(false);
  const [printerWidth, setPrinterWidthState] = useState(getPrinterWidth());
  const [connMode, setConnMode] = useState<ConnectionMode>(getConnectionMode());
  const [allowCaptainPrint, setAllowCaptainPrint] = useState(false);
  const [askBeforePrint, setAskBeforePrint] = useState(false);
  const [isSavingPrinterOpts, setIsSavingPrinterOpts] = useState(false);

  useEffect(() => {
    if (connMode === "serial" && isWebSerialSupported()) {
      reconnectSerial().then((ok) => setSerialConnected(ok));
    }
    if (connMode === "bluetooth" && isWebBluetoothSupported()) {
      reconnectBluetooth().then((ok) => setBtConnected(ok));
    }
  }, [connMode]);

  const handleConnectSerial = async (): Promise<void> => {
    setPrinterLoading(true);
    try {
      await connectSerial();
      setSerialConnected(true);
      toast.success("Printer connected via Serial");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setPrinterLoading(false);
    }
  };

  const handleDisconnectSerial = async (): Promise<void> => {
    await disconnectSerial();
    setSerialConnected(false);
    toast.success("Printer disconnected");
  };

  const handleConnectBluetooth = async (): Promise<void> => {
    setPrinterLoading(true);
    try {
      await connectBluetooth();
      setBtConnected(true);
      toast.success("Printer connected via Bluetooth");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setPrinterLoading(false);
    }
  };

  const handleDisconnectBluetooth = async (): Promise<void> => {
    await disconnectBluetooth();
    setBtConnected(false);
    toast.success("Bluetooth printer disconnected");
  };

  const handleConnModeChange = (mode: ConnectionMode): void => {
    setConnectionMode(mode);
    setConnMode(mode);
  };

  const testReceiptData = {
    storeName: store?.name || "Test Store",
    orderId: "TEST-001",
    items: [
      { item_id: "1", item_name: "Sample Item 1", item_price: 100, quantity: 2, row_total: 200 },
      { item_id: "2", item_name: "Sample Item 2", item_price: 50, quantity: 1, row_total: 50 },
    ],
    total: 250,
    date: new Date().toLocaleString("en-IN"),
  };

  const handleTestPrint = async (): Promise<void> => {
    try {
      await printReceipt(buildEscPosReceipt(testReceiptData), buildHtmlReceipt(testReceiptData));
      toast.success("Test receipt sent to printer");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleWidthChange = (width: "80mm" | "58mm"): void => {
    setPrinterWidth(width);
    setPrinterWidthState(width);
  };

  const handleSavePrinterOpts = async (): Promise<void> => {
    if (!storeId) return;
    setIsSavingPrinterOpts(true);
    try {
      await storeApi.update(storeId, {
        allow_captain_print: allowCaptainPrint,
        ask_before_print: askBeforePrint,
      });
      const refreshed = await storeApi.getByIdAdmin(storeId);
      setStore(refreshed);
      try { localStorage.setItem("store", JSON.stringify(refreshed)); } catch { /* ignore */ }
      toast.success("Printer options saved");
    } catch {
      toast.error("Failed to save printer options");
    } finally {
      setIsSavingPrinterOpts(false);
    }
  };

  useEffect(() => {
    if (!storeId) return;
    Promise.all([
      storeApi.getByIdAdmin(storeId),
      storeApi.getPaymentConfig(storeId),
      storeApi.getSubscription(storeId).catch(() => null),
    ])
      .then(([storeData, configData, subData]) => {
        setStore(storeData);
        setEditData(storeData);
        setLogoPreview(storeData.logo || "");
        setAllowCaptainPrint(!!storeData.allow_captain_print);
        setAskBeforePrint(!!storeData.ask_before_print);
        if (subData) setSubscription(subData);
        if (configData.configured) {
          setPaymentConfig({
            payment_gateway: configData.payment_gateway || "phonepe",
            phonepe_client_id: configData.phonepe_client_id || "",
            phonepe_client_secret: configData.phonepe_client_secret || "",
            phonepe_client_version: configData.phonepe_client_version || 1,
            phonepe_env: configData.phonepe_env || "SANDBOX",
            phonepe_callback_username: configData.phonepe_callback_username || "",
            phonepe_callback_password: configData.phonepe_callback_password || "",
          });
        }
      })
      .catch(() => setStore(null))
      .finally(() => setIsLoading(false));
  }, [storeId]);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleImageUpload(file, setUploading);
    if (!url) return;
    setLogoPreview(url);
    setEditData((p) => ({ ...p, logo: url }));
  };

  const handleSaveProfile = async (): Promise<void> => {
    if (!storeId || !store) return;
    setIsSaving(true);
    try {
      const payload: Partial<Store> = {};
      for (const key of EDITABLE_KEYS) {
        payload[key as keyof Store] = editData[key as keyof Store] as never;
      }
      if (editData.logo !== store.logo) {
        payload.logo = editData.logo;
      }
      if (canConfigureCharges(store)) {
        payload.delivery_fee_enabled = !!editData.delivery_fee_enabled;
        payload.delivery_fee = Number(editData.delivery_fee) || 0;
        payload.gst_enabled = !!editData.gst_enabled;
        payload.gst_percent = Number(editData.gst_percent) || 0;
        payload.gst_inclusive = !!editData.gst_inclusive;
        payload.gst_exempt = !!editData.gst_exempt;
      }
      await storeApi.update(storeId, payload);
      const refreshed = await storeApi.getByIdAdmin(storeId);
      setStore(refreshed);
      setEditData(refreshed);
      setLogoPreview(refreshed.logo || "");
      localStorage.setItem("store", JSON.stringify(refreshed));
      localStorage.setItem("store_name", refreshed.name);
      toast.success("Profile updated successfully");
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePayment = async (): Promise<void> => {
    if (!storeId) return;
    setIsSavingPayment(true);
    try {
      await storeApi.updatePaymentConfig(storeId, paymentConfig);
      toast.success("Payment configuration updated successfully");
    } catch {
      toast.error("Failed to update payment configuration");
    } finally {
      setIsSavingPayment(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  if (!store) {
    return <div className="text-center py-12 text-subtle">Store not found</div>;
  }

  // Charges tab (GST + delivery fee) applies to every store type except
  // food-court counters. Theatre keeps the deliver-to-seat wording.
  const showCharges = canConfigureCharges(store);
  const isTheatre = store.type === "theatre";
  const deliveryFeeTitle = isTheatre ? "Enable deliver-to-seat charge" : "Enable delivery charge";
  const deliveryFeeHint = isTheatre
    ? "Added only when the customer chooses “Deliver to Seat”."
    : "Added only when the customer chooses “Delivery”.";

  return (
    <div className="mx-auto space-y-6">
      <Breadcrumb items={[{ label: store.name }, { label: "Account" }]} />

      <div>
        <h1 className="text-2xl font-semibold text-heading">Account</h1>
        <p className="text-sm text-subtle mt-1">Manage your store profile and settings</p>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab("profile")}
          className={cn(
            "flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-colors shrink-0 whitespace-nowrap",
            activeTab === "profile"
              ? "bg-heading text-white"
              : "border border-card-border text-heading hover:bg-muted-bg"
          )}
        >
          <User size={16} />
          Profile
        </button>
        {showCharges && (
          <button
            onClick={() => setActiveTab("charges")}
            className={cn(
              "flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-colors shrink-0 whitespace-nowrap",
              activeTab === "charges"
                ? "bg-heading text-white"
                : "border border-card-border text-heading hover:bg-muted-bg"
            )}
          >
            <Receipt size={16} />
            Charges
          </button>
        )}
        <button
          onClick={() => setActiveTab("payment")}
          className={cn(
            "flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-colors shrink-0 whitespace-nowrap",
            activeTab === "payment"
              ? "bg-heading text-white"
              : "border border-card-border text-heading hover:bg-muted-bg"
          )}
        >
          <CreditCard size={16} />
          Payment Provider
        </button>
        <button
          onClick={() => setActiveTab("subscription")}
          className={cn(
            "flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-colors shrink-0 whitespace-nowrap",
            activeTab === "subscription"
              ? "bg-heading text-white"
              : "border border-card-border text-heading hover:bg-muted-bg"
          )}
        >
          <Crown size={16} />
          Subscription
        </button>
        <button
          onClick={() => setActiveTab("printer")}
          className={cn(
            "flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-colors shrink-0 whitespace-nowrap",
            activeTab === "printer"
              ? "bg-heading text-white"
              : "border border-card-border text-heading hover:bg-muted-bg"
          )}
        >
          <Printer size={16} />
          Printer
        </button>
        <button
          onClick={() => setActiveTab("location")}
          className={cn(
            "flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-full transition-colors shrink-0 whitespace-nowrap",
            activeTab === "location"
              ? "bg-heading text-white"
              : "border border-card-border text-heading hover:bg-muted-bg"
          )}
        >
          <MapPin size={16} />
          Location
        </button>
      </div>

      {activeTab === "profile" && (
        <div className="bg-white rounded-xl border border-card-border">
          <div className="flex items-center gap-2.5 px-6 py-5">
            <StoreIcon size={20} className="text-heading" />
            <h2 className="text-base font-semibold text-heading">Store Information</h2>
          </div>

          <div className="px-6 pb-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <label className="cursor-pointer shrink-0">
                  {logoPreview ? (
                    <img src={logoPreview} alt={store.name} className="w-14 h-14 rounded-full object-cover border border-card-border hover:opacity-80 transition-opacity" />
                  ) : (
                    <div className="w-14 h-14 rounded-full border border-dashed border-card-border flex items-center justify-center hover:bg-muted-bg transition-colors">
                      <Upload size={18} className="text-subtle" />
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                </label>
                <div>
                  <p className="text-sm font-semibold text-heading">{store.name}</p>
                  {store.store_url && (
                    <a href={store.store_url} target="_blank" rel="noopener noreferrer" className="text-sm text-subtle hover:text-heading font-medium break-all transition-colors">
                      {store.store_url}
                    </a>
                  )}
                </div>
              </div>
              <div>
                <p className="text-sm text-center font-semibold text-heading">QR Code</p>
              {(qrUrl || store.qr_code) && (
                <img src={qrUrl || store.qr_code} alt="QR Code" className="w-20 h-20 rounded-lg border border-card-border shrink-0" />
              )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-muted-bg border border-card-border flex items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-bold text-heading">Show in customer app</p>
                <p className="text-xs text-subtle mt-0.5">ON = this store and its items appear in the mobile app.</p>
              </div>
              <button
                onClick={async () => {
                  if (!storeId) return;
                  try {
                    const next = !((store?.show_in_app ?? (store?.type === "restaurant" || store?.type === "cafe")) ?? false);
                    await storeApi.update(storeId, { show_in_app: next });
                    const refreshed = await storeApi.getByIdAdmin(storeId);
                    setStore(refreshed);
                    try { localStorage.setItem("store", JSON.stringify(refreshed)); } catch { /* ignore */ }
                    toast.success(next ? "Visible in app" : "Hidden from app");
                  } catch {
                    toast.error("Save failed");
                  }
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${((store?.show_in_app ?? (store?.type === "restaurant" || store?.type === "cafe")) ?? false) ? "bg-coral" : "bg-gray-300"}`}
              >
                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform translate-y-0.5 ${((store?.show_in_app ?? (store?.type === "restaurant" || store?.type === "cafe")) ?? false) ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-muted-bg border border-card-border flex items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-bold text-heading">Pure veg store</p>
                <p className="text-xs text-subtle mt-0.5">ON = Pure Veg badge on the app home card.</p>
              </div>
              <button
                onClick={async () => {
                  if (!storeId) return;
                  try {
                    const next = !(store?.pure_veg ?? false);
                    await storeApi.update(storeId, { pure_veg: next });
                    const refreshed = await storeApi.getByIdAdmin(storeId);
                    setStore(refreshed);
                    try { localStorage.setItem("store", JSON.stringify(refreshed)); } catch { /* ignore */ }
                    toast.success(next ? "Pure Veg ON" : "Pure Veg OFF");
                  } catch {
                    toast.error("Save failed");
                  }
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${store?.pure_veg ? "bg-green-600" : "bg-gray-300"}`}
              >
                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform translate-y-0.5 ${store?.pure_veg ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Store Name</label>
                <input
                  type="text"
                  value={String(editData.name || "")}
                  onChange={(e) => setEditData((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Email Address</label>
                <input
                  type="email"
                  value={store.email ?? ""}
                  disabled
                  placeholder="Not set"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                />
                <p className="text-xs text-subtle mt-1">Email cannot be changed</p>
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Phone</label>
                <input
                  type="tel"
                  value={String(editData.phone || "")}
                  onChange={(e) => setEditData((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="Enter phone number"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Store Type</label>
                <input
                  type="text"
                  value={store.type}
                  disabled
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">GSTIN</label>
                <input
                  type="text"
                  value={store.gstin ?? ""}
                  disabled
                  placeholder="Not set"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                />
                <p className="text-xs text-subtle mt-1">Only super admin can change GSTIN</p>
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">FSSAI Number</label>
                <input
                  type="text"
                  value={store.fssai_number ?? ""}
                  disabled
                  placeholder="Not set"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                />
                <p className="text-xs text-subtle mt-1">Only super admin can change FSSAI number</p>
              </div>

              <div className="md:col-span-2">
                <label className="text-sm font-medium text-heading mb-1.5 block">Address</label>
                <textarea
                  value={String(editData.address || "")}
                  onChange={(e) => setEditData((p) => ({ ...p, address: e.target.value }))}
                  rows={2}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading"
                />
              </div>

              {/* <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Admin</label>
                <input
                  type="text"
                  value={store.admin_username}
                  disabled
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                />
              </div> */}

              {/* {store.store_url && (
                <div>
                  <label className="text-sm font-medium text-heading mb-1.5 block">Store URL</label>
                  <a href={store.store_url} target="_blank" rel="noopener noreferrer" className="text-sm text-heading hover:opacity-80 font-medium break-all transition-opacity">
                    {store.store_url}
                  </a>
                </div>
              )} */}

            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={handleSaveProfile}
                disabled={isSaving || uploading}
                className="flex items-center gap-2 px-5 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : null}
                {isSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "charges" && (
        <div className="bg-white rounded-xl border border-card-border">
          <div className="flex items-center gap-2.5 px-6 py-5">
            <Receipt size={20} className="text-heading" />
            <h2 className="text-base font-semibold text-heading">Charges &amp; Taxes</h2>
          </div>

          <div className="px-6 pb-6 space-y-6">
            <div className="space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!editData.delivery_fee_enabled}
                  onChange={(e) => setEditData((p) => ({ ...p, delivery_fee_enabled: e.target.checked }))}
                  className="w-4 h-4 accent-coral"
                />
                <span className="text-sm font-medium text-heading">{deliveryFeeTitle}</span>
              </label>
              <div className="max-w-xs">
                <label className="text-sm font-medium text-heading mb-1.5 block">Delivery Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editData.delivery_fee ?? ""}
                  onChange={(e) => setEditData((p) => ({ ...p, delivery_fee: e.target.value === "" ? 0 : Number(e.target.value) }))}
                  disabled={!editData.delivery_fee_enabled}
                  placeholder="0"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading disabled:bg-muted-bg disabled:text-subtle"
                />
                <p className="text-xs text-subtle mt-1">{deliveryFeeHint}</p>
              </div>
            </div>

            <div className="border-t border-card-border" />

            <div className="space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!editData.gst_enabled}
                  onChange={(e) => setEditData((p) => ({ ...p, gst_enabled: e.target.checked }))}
                  className="w-4 h-4 accent-coral"
                />
                <span className="text-sm font-medium text-heading">Enable GST</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
                <div>
                  <label className="text-sm font-medium text-heading mb-1.5 block">GST Type</label>
                  <select
                    value={editData.gst_exempt ? "exempt" : editData.gst_inclusive ? "inclusive" : "exclusive"}
                    onChange={(e) => {
                      const value = e.target.value;
                      setEditData((p) => ({
                        ...p,
                        gst_exempt: value === "exempt",
                        gst_inclusive: value === "inclusive",
                        gst_percent: value === "exempt" ? 0 : p.gst_percent,
                      }));
                    }}
                    disabled={!editData.gst_enabled}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading disabled:bg-muted-bg disabled:text-subtle"
                  >
                    <option value="exclusive">Exclusive</option>
                    <option value="inclusive">Inclusive</option>
                    <option value="exempt">Exempt</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium text-heading mb-1.5 block">GST (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={editData.gst_percent ?? ""}
                    onChange={(e) => setEditData((p) => ({ ...p, gst_percent: e.target.value === "" ? 0 : Number(e.target.value) }))}
                    disabled={!editData.gst_enabled || !!editData.gst_exempt}
                    placeholder="0"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading disabled:bg-muted-bg disabled:text-subtle"
                  />
                </div>
              </div>
              <p className="text-xs text-subtle mt-1.5">
                {editData.gst_exempt
                  ? "GST is exempt on this store. Sales are reported as exempt supplies with no CGST/SGST."
                  : editData.gst_inclusive
                    ? "Prices already include GST — it will be split out on the order, and the customer pays the listed price."
                    : "GST is added on top of the items subtotal at checkout."}
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={handleSaveProfile}
                disabled={isSaving || uploading}
                className="flex items-center gap-2 px-5 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : null}
                {isSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "subscription" && (
        <div className="bg-white rounded-xl border border-card-border">
          <div className="flex items-center gap-2.5 px-6 py-5">
            <Crown size={20} className="text-heading" />
            <h2 className="text-base font-semibold text-heading">Subscription</h2>
          </div>

          <div className="px-6 pb-6">
            {subscription?.subscribed ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="text-sm font-medium text-heading mb-1.5 block">Plan</label>
                  <input
                    type="text"
                    value={subscription.plan_slug ? `${subscription.plan_slug.charAt(0).toUpperCase()}${subscription.plan_slug.slice(1)}` : "-"}
                    disabled
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-heading mb-1.5 block">Billing Cycle</label>
                  <input
                    type="text"
                    value={subscription.billing_cycle ? `${subscription.billing_cycle.charAt(0).toUpperCase()}${subscription.billing_cycle.slice(1)}` : "-"}
                    disabled
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-heading mb-1.5 block">Status</label>
                  <div>
                    <span className={cn(
                      "px-2.5 py-1 text-xs font-medium rounded-full",
                      subscription.status === "active" || subscription.status === "trial"
                        ? "bg-green-50 text-green-700"
                        : "bg-red-50 text-red-700"
                    )}>
                      {subscription.status ? `${subscription.status.charAt(0).toUpperCase()}${subscription.status.slice(1)}` : "-"}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-heading mb-1.5 block">Expires On</label>
                  <input
                    type="text"
                    value={subscription.expires_at ? new Date(subscription.expires_at).toLocaleDateString() : "-"}
                    disabled
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                  />
                </div>
              </div>
            ) : (
              <p className="text-sm text-subtle">No active subscription found.</p>
            )}
          </div>
        </div>
      )}

      {activeTab === "payment" && (
        <div className="bg-white rounded-xl border border-card-border">
          <div className="flex items-center gap-2.5 px-6 py-5">
            <CreditCard size={20} className="text-heading" />
            <h2 className="text-base font-semibold text-heading">Payment Configuration</h2>
          </div>

          <div className="px-6 pb-6 space-y-5">
            <div className="p-4 rounded-xl bg-muted-bg border border-card-border flex items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-bold text-heading">Automatic QR (PhonePe partner)</p>
                <p className="text-xs text-subtle mt-0.5">ON = per-bill QR, money direct to your bank. OFF = today's manual flow.</p>
              </div>
              <button
                onClick={async () => {
                  if (!storeId) return;
                  try {
                    const next = !store?.auto_qr;
                    await storeApi.update(storeId, { auto_qr: next });
                    const refreshed = await storeApi.getByIdAdmin(storeId);
                    setStore(refreshed);
                    try { localStorage.setItem("store", JSON.stringify(refreshed)); } catch { /* ignore */ }
                    toast.success(next ? "Automatic QR ON" : "Automatic QR OFF");
                  } catch {
                    toast.error("Save failed");
                  }
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${store?.auto_qr ? "bg-coral" : "bg-gray-300"}`}
              >
                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform translate-y-0.5 ${store?.auto_qr ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Payment Gateway</label>
                <input
                  type="text"
                  value="PhonePe"
                  disabled
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border bg-muted-bg text-subtle"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Environment</label>
                <select
                  value={paymentConfig.phonepe_env}
                  onChange={(e) => setPaymentConfig((p) => ({ ...p, phonepe_env: e.target.value }))}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading"
                >
                  <option value="SANDBOX">Sandbox</option>
                  <option value="PRODUCTION">Production</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Client ID</label>
                <input
                  type="text"
                  value={paymentConfig.phonepe_client_id}
                  onChange={(e) => setPaymentConfig((p) => ({ ...p, phonepe_client_id: e.target.value }))}
                  placeholder="Enter PhonePe Client ID"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Client Secret</label>
                <div className="relative">
                  <input
                    type={showSecret ? "text" : "password"}
                    value={paymentConfig.phonepe_client_secret}
                    onChange={(e) => setPaymentConfig((p) => ({ ...p, phonepe_client_secret: e.target.value }))}
                    placeholder="Enter PhonePe Client Secret"
                    className="w-full px-3 py-2.5 pr-10 text-sm rounded-lg border border-card-border text-heading"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-heading transition-colors"
                  >
                    {showSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Client Version</label>
                <input
                  type="number"
                  value={paymentConfig.phonepe_client_version}
                  onChange={(e) => setPaymentConfig((p) => ({ ...p, phonepe_client_version: Number(e.target.value) }))}
                  min={1}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Callback Username</label>
                <input
                  type="text"
                  value={paymentConfig.phonepe_callback_username}
                  onChange={(e) => setPaymentConfig((p) => ({ ...p, phonepe_callback_username: e.target.value }))}
                  placeholder="Enter Callback Username"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-card-border text-heading"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-heading mb-1.5 block">Callback Password</label>
                <div className="relative">
                  <input
                    type={showCallbackPassword ? "text" : "password"}
                    value={paymentConfig.phonepe_callback_password}
                    onChange={(e) => setPaymentConfig((p) => ({ ...p, phonepe_callback_password: e.target.value }))}
                    placeholder="Enter Callback Password"
                    className="w-full px-3 py-2.5 pr-10 text-sm rounded-lg border border-card-border text-heading"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCallbackPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-heading transition-colors"
                  >
                    {showCallbackPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={handleSavePayment}
                disabled={isSavingPayment}
                className="flex items-center gap-2 px-5 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
              >
                {isSavingPayment ? <Loader2 size={16} className="animate-spin" /> : null}
                {isSavingPayment ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "printer" && (
        <div className="bg-white rounded-xl border border-card-border">
          <div className="flex items-center gap-2.5 px-6 py-5">
            <Printer size={20} className="text-heading" />
            <h2 className="text-base font-semibold text-heading">Thermal Printer</h2>
          </div>

          <div className="px-6 pb-6 space-y-6">
            <div>
              <label className="text-sm font-medium text-heading mb-2 block">Connection Mode</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  onClick={() => handleConnModeChange("bluetooth")}
                  className={cn(
                    "px-4 py-3 text-sm font-medium rounded-lg border transition-colors text-left",
                    connMode === "bluetooth"
                      ? "bg-heading text-white border-heading"
                      : "border-card-border text-heading hover:bg-muted-bg"
                  )}
                >
                  Bluetooth
                  <span className={cn("block text-xs mt-0.5", connMode === "bluetooth" ? "opacity-70" : "text-subtle")}>Auto-print via Bluetooth (recommended)</span>
                </button>
                <button
                  onClick={() => handleConnModeChange("serial")}
                  className={cn(
                    "px-4 py-3 text-sm font-medium rounded-lg border transition-colors text-left",
                    connMode === "serial"
                      ? "bg-heading text-white border-heading"
                      : "border-card-border text-heading hover:bg-muted-bg"
                  )}
                >
                  USB (Serial)
                  <span className={cn("block text-xs mt-0.5", connMode === "serial" ? "opacity-70" : "text-subtle")}>Auto-print via COM port</span>
                </button>
                <button
                  onClick={() => handleConnModeChange("browser")}
                  className={cn(
                    "px-4 py-3 text-sm font-medium rounded-lg border transition-colors text-left",
                    connMode === "browser"
                      ? "bg-heading text-white border-heading"
                      : "border-card-border text-heading hover:bg-muted-bg"
                  )}
                >
                  Browser Print
                  <span className={cn("block text-xs mt-0.5", connMode === "browser" ? "opacity-70" : "text-subtle")}>Any printer (shows print dialog)</span>
                </button>
              </div>
            </div>

            {connMode === "bluetooth" && (
              !isWebBluetoothSupported() ? (
                <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle size={20} className="text-danger shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-heading">Web Bluetooth not supported</p>
                    <p className="text-xs text-subtle mt-1">Please use Google Chrome or Microsoft Edge. Or switch to Browser Print mode.</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 p-4 rounded-lg border border-card-border">
                  {btConnected ? (
                    <CheckCircle2 size={20} className="text-success shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle size={20} className="text-subtle shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <p className="text-sm font-medium text-heading">
                      {btConnected ? "Bluetooth Printer Connected" : "No Bluetooth Printer Connected"}
                    </p>
                    <p className="text-xs text-subtle mt-1">
                      {btConnected
                        ? "Receipts will auto-print when orders are created."
                        : "Make sure the printer is powered on with Bluetooth enabled."}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {btConnected ? (
                      <button
                        onClick={handleDisconnectBluetooth}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-danger border border-danger/30 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Unplug size={14} />
                        Disconnect
                      </button>
                    ) : (
                      <button
                        onClick={handleConnectBluetooth}
                        disabled={printerLoading}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-coral rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
                      >
                        {printerLoading ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                        {printerLoading ? "Connecting..." : "Connect Printer"}
                      </button>
                    )}
                  </div>
                </div>
              )
            )}

            {connMode === "serial" && (
              !isWebSerialSupported() ? (
                <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle size={20} className="text-danger shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-heading">Web Serial not supported</p>
                    <p className="text-xs text-subtle mt-1">Please use Google Chrome or Microsoft Edge. Or switch to Browser Print mode.</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 p-4 rounded-lg border border-card-border">
                  {serialConnected ? (
                    <CheckCircle2 size={20} className="text-success shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle size={20} className="text-subtle shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <p className="text-sm font-medium text-heading">
                      {serialConnected ? "Serial Printer Connected" : "No Serial Printer Connected"}
                    </p>
                    <p className="text-xs text-subtle mt-1">
                      {serialConnected
                        ? "Receipts will auto-print when orders are created."
                        : "Connect a printer via COM/Serial port for auto-printing."}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {serialConnected ? (
                      <button
                        onClick={handleDisconnectSerial}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-danger border border-danger/30 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Unplug size={14} />
                        Disconnect
                      </button>
                    ) : (
                      <button
                        onClick={handleConnectSerial}
                        disabled={printerLoading}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-coral rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
                      >
                        {printerLoading ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                        {printerLoading ? "Connecting..." : "Connect Printer"}
                      </button>
                    )}
                  </div>
                </div>
              )
            )}

            <div>
              <label className="text-sm font-medium text-heading mb-2 block">Paper Width</label>
              <div className="flex gap-3">
                <button
                  onClick={() => handleWidthChange("80mm")}
                  className={cn(
                    "flex-1 px-4 py-3 text-sm font-medium rounded-lg border transition-colors",
                    printerWidth === "80mm"
                      ? "bg-heading text-white border-heading"
                      : "border-card-border text-heading hover:bg-muted-bg"
                  )}
                >
                  80mm
                  <span className="block text-xs mt-0.5 opacity-70">Standard (48 chars)</span>
                </button>
                <button
                  onClick={() => handleWidthChange("58mm")}
                  className={cn(
                    "flex-1 px-4 py-3 text-sm font-medium rounded-lg border transition-colors",
                    printerWidth === "58mm"
                      ? "bg-heading text-white border-heading"
                      : "border-card-border text-heading hover:bg-muted-bg"
                  )}
                >
                  58mm
                  <span className="block text-xs mt-0.5 opacity-70">Compact (32 chars)</span>
                </button>
              </div>
            </div>

            <div className="space-y-3 p-4 rounded-lg border border-card-border">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span>
                  <span className="block text-sm font-medium text-heading">Captain Printing</span>
                  <span className="block text-xs text-subtle mt-0.5">ON = captain pairs printer on his device and prints direct. OFF = single counter printer via admin.</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowCaptainPrint}
                  onClick={() => setAllowCaptainPrint((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${allowCaptainPrint ? "bg-coral" : "bg-gray-300"}`}
                >
                  <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform ${allowCaptainPrint ? "translate-x-5" : "translate-x-0.5"}`} />
                </button>
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span>
                  <span className="block text-sm font-medium text-heading">Ask before print</span>
                  <span className="block text-xs text-subtle mt-0.5">ON = show Do you want to print the bill Yes/No. OFF = print automatic.</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={askBeforePrint}
                  onClick={() => setAskBeforePrint((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${askBeforePrint ? "bg-coral" : "bg-gray-300"}`}
                >
                  <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform ${askBeforePrint ? "translate-x-5" : "translate-x-0.5"}`} />
                </button>
              </label>
              <div className="flex justify-end">
                <button
                  onClick={handleSavePrinterOpts}
                  disabled={isSavingPrinterOpts}
                  className="flex items-center gap-2 px-5 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
                >
                  {isSavingPrinterOpts ? <Loader2 size={14} className="animate-spin" /> : null}
                  {isSavingPrinterOpts ? "Saving..." : "Save Printer Options"}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={handleTestPrint}
                disabled={(connMode === "serial" && !serialConnected) || (connMode === "bluetooth" && !btConnected)}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-heading border border-card-border rounded-lg hover:bg-muted-bg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Printer size={14} />
                Print Test Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "location" && store && (
        <LocationTab storeId={storeId} initialLat={store.lat ?? null} initialLng={store.lng ?? null} />
      )}
    </div>
  );
}

function LocationTab({ storeId, initialLat, initialLng }: { storeId: string; initialLat: number | null; initialLng: number | null }) {
  const [lat, setLat] = useState<number | null>(initialLat);
  const [lng, setLng] = useState<number | null>(initialLng);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const useMyLocation = (): void => {
    if (!navigator.geolocation) {
      toast.error("Location not supported on this device");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(p.coords.latitude);
        setLng(p.coords.longitude);
        setLocating(false);
        toast.success("Pinned your current location. Move it by clicking if needed.");
      },
      () => {
        setLocating(false);
        toast.error("Could not get location. Allow location access and try again.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSave = async (): Promise<void> => {
    if (lat == null || lng == null) {
      toast.error("Drop a pin on the map first");
      return;
    }
    setSaving(true);
    try {
      await storeApi.update(storeId, { lat, lng });
      toast.success("Shop location saved");
    } catch {
      toast.error("Failed to save location");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-card-border p-6 space-y-4">
      <div className="flex items-center gap-2.5">
        <MapPin size={20} className="text-heading" />
        <h2 className="text-base font-semibold text-heading">Shop Location</h2>
      </div>
      <p className="text-sm text-subtle">Stand inside your shop and tap the button, or click the map. Delivery distance is measured from this pin.</p>
      <button
        onClick={useMyLocation}
        disabled={locating}
        className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-coral rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
      >
        {locating ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />}
        {locating ? "Locating..." : "Use my current location"}
      </button>
      <StorePinMap lat={lat} lng={lng} onChange={(la, ln) => { setLat(la); setLng(ln); }} />
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving || lat == null}
          className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-heading rounded-lg hover:opacity-90 disabled:opacity-50 transition-colors"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : null}
          {saving ? "Saving..." : "Save Location"}
        </button>
      </div>
    </div>
  );
}
