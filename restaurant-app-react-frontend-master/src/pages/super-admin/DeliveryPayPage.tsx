import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { deliveryPayApi } from "@/lib/api";
import type { DeliveryPaySettings } from "@/lib/api";

const DEFAULTS: DeliveryPaySettings = {
  base_pay: 20,
  per_km_rate: 8,
  free_km: 2,
  commission_percent: 10,
  cust_base: 25,
  cust_per_km: 7,
  cust_free_km: 2,
};

export default function DeliveryPayPage() {
  const [saved, setSaved] = useState<DeliveryPaySettings>(DEFAULTS);
  const [custBase, setCustBase] = useState("25");
  const [custPerKm, setCustPerKm] = useState("7");
  const [custFreeKm, setCustFreeKm] = useState("2");
  const [commission, setCommission] = useState("10");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    deliveryPayApi
      .get()
      .then((d) => {
        setSaved(d);
        setCustBase(String(d.cust_base));
        setCustPerKm(String(d.cust_per_km));
        setCustFreeKm(String(d.cust_free_km));
        setCommission(String(d.commission_percent));
      })
      .catch(() => toast.error("Failed to load pay settings"))
      .finally(() => setLoading(false));
  }, []);

  const feePreview = (km: number): number => {
    const base = Number(custBase) || 0;
    const rate = Number(custPerKm) || 0;
    const free = Number(custFreeKm) || 0;
    return Math.round((base + rate * Math.max(0, km - free)) * 100) / 100;
  };

  const netPreview = (km: number): number => {
    const pct = Number(commission) || 0;
    return Math.round(feePreview(km) * (1 - pct / 100) * 100) / 100;
  };

  const handleSave = async (): Promise<void> => {
    const data: DeliveryPaySettings = {
      ...saved,
      cust_base: Number(custBase),
      cust_per_km: Number(custPerKm),
      cust_free_km: Number(custFreeKm),
      commission_percent: Number(commission),
    };
    if (!(data.cust_base >= 0 && data.cust_per_km >= 0 && data.cust_free_km >= 0)) {
      toast.error("Fee numbers must be 0 or more");
      return;
    }
    if (!(data.commission_percent >= 0 && data.commission_percent <= 90)) {
      toast.error("Commission must be 0 to 90");
      return;
    }
    setSaving(true);
    try {
      const res = await deliveryPayApi.update(data);
      setSaved(res);
      setCustBase(String(res.cust_base));
      setCustPerKm(String(res.cust_per_km));
      setCustFreeKm(String(res.cust_free_km));
      setCommission(String(res.commission_percent));
      toast.success("Delivery pay saved");
    } catch {
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  const field = "w-full rounded-lg border border-card-border px-3 py-2 text-sm text-heading outline-none focus:border-coral";

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Admin" }, { label: "Delivery Pay" }]} />
      <h1 className="text-2xl font-semibold text-heading">Delivery Fee & Commission</h1>
      <p className="text-sm text-subtle -mt-4">
        One pie. Customer pays distance fee. You take commission %. Rider gets the rest.
      </p>
      <div className="grid gap-4 max-w-md">
        <label className="block">
          <span className="text-sm font-medium text-heading">Base fee (Rs)</span>
          <input type="number" min={0} value={custBase} onChange={(e) => setCustBase(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-heading">Per km rate (Rs)</span>
          <input type="number" min={0} value={custPerKm} onChange={(e) => setCustPerKm(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-heading">Free km</span>
          <input type="number" min={0} value={custFreeKm} onChange={(e) => setCustFreeKm(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-heading">Sopzy commission % (from fee)</span>
          <input type="number" min={0} max={90} value={commission} onChange={(e) => setCommission(e.target.value)} className={field} />
        </label>
        <div className="rounded-lg bg-muted-bg p-3 text-sm text-heading">
          2 km trip: fee Rs.{feePreview(2)}, rider Rs.{netPreview(2)} · 10 km trip: fee Rs.{feePreview(10)}, rider Rs.{netPreview(10)}
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center justify-center gap-2 rounded-lg bg-coral px-4 py-2.5 text-sm font-medium text-white hover:bg-coral-hover disabled:opacity-50"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save
        </button>
      </div>
    </div>
  );
}
