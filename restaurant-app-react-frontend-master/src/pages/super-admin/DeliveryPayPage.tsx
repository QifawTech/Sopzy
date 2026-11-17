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
  delivery_gst_percent: 18,
  multi_store_enabled: true,
  max_stores_per_order: 2,
  multi_store_radius_km: 3,
  multi_store_max_gap_km: 2,
  route_optimize_by: "eta",
  store_commission_percent: 10,
  commission_gst_percent: 18,
  pg_fee_percent: 0,
  gateway_gst_percent: 18,
  transfer_fee: 0,
  transfer_fee_gst_percent: 18,
  rider_tds_percent: 0,
};

export default function DeliveryPayPage() {
  const [saved, setSaved] = useState<DeliveryPaySettings>(DEFAULTS);
  const [custBase, setCustBase] = useState("25");
  const [custPerKm, setCustPerKm] = useState("7");
  const [custFreeKm, setCustFreeKm] = useState("2");
  const [deliveryGst, setDeliveryGst] = useState("18");
  const [commission, setCommission] = useState("10");
  const [maxStores, setMaxStores] = useState("2");
  const [radiusKm, setRadiusKm] = useState("3");
  const [gapKm, setGapKm] = useState("2");
  const [multiEnabled, setMultiEnabled] = useState(true);
  const [optimizeBy, setOptimizeBy] = useState<"eta" | "distance">("eta");
  const [storeCommission, setStoreCommission] = useState("10");
  const [commissionGst, setCommissionGst] = useState("18");
  const [pgFee, setPgFee] = useState("0");
  const [gatewayGst, setGatewayGst] = useState("18");
  const [transferFee, setTransferFee] = useState("0");
  const [transferGst, setTransferGst] = useState("18");
  const [riderTds, setRiderTds] = useState("0");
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
        setDeliveryGst(String(d.delivery_gst_percent));
        setCommission(String(d.commission_percent));
        setMaxStores(String(d.max_stores_per_order));
        setRadiusKm(String(d.multi_store_radius_km));
        setGapKm(String(d.multi_store_max_gap_km));
        setMultiEnabled(d.multi_store_enabled);
        setOptimizeBy(d.route_optimize_by);
        setStoreCommission(String(d.store_commission_percent));
        setCommissionGst(String(d.commission_gst_percent));
        setPgFee(String(d.pg_fee_percent));
        setGatewayGst(String(d.gateway_gst_percent));
        setTransferFee(String(d.transfer_fee));
        setTransferGst(String(d.transfer_fee_gst_percent));
        setRiderTds(String(d.rider_tds_percent));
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

  const gstPreview = (km: number): number => {
    const pct = Number(deliveryGst) || 0;
    return Math.round(feePreview(km) * pct / 100 * 100) / 100;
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
      delivery_gst_percent: Number(deliveryGst),
      commission_percent: Number(commission),
      max_stores_per_order: Number(maxStores),
      multi_store_radius_km: Number(radiusKm),
      multi_store_max_gap_km: Number(gapKm),
      multi_store_enabled: multiEnabled,
      route_optimize_by: optimizeBy,
      store_commission_percent: Number(storeCommission),
      commission_gst_percent: Number(commissionGst),
      pg_fee_percent: Number(pgFee),
      gateway_gst_percent: Number(gatewayGst),
      transfer_fee: Number(transferFee),
      transfer_fee_gst_percent: Number(transferGst),
      rider_tds_percent: Number(riderTds),
    };
    if (!(data.cust_base >= 0 && data.cust_per_km >= 0 && data.cust_free_km >= 0)) {
      toast.error("Fee numbers must be 0 or more");
      return;
    }
    if (!(data.commission_percent >= 0 && data.commission_percent <= 90)) {
      toast.error("Commission must be 0 to 90");
      return;
    }
    if (!(data.store_commission_percent >= 0 && data.store_commission_percent <= 90)) {
      toast.error("Store commission must be 0 to 90");
      return;
    }
    if (!(data.delivery_gst_percent >= 0 && data.delivery_gst_percent <= 50)) {
      toast.error("Delivery GST must be 0 to 50");
      return;
    }
    if (!(data.pg_fee_percent >= 0 && data.pg_fee_percent <= 10)) {
      toast.error("Payment gateway fee must be 0 to 10");
      return;
    }
    setSaving(true);
    try {
      const res = await deliveryPayApi.update(data);
      setSaved(res);
      setCustBase(String(res.cust_base));
      setCustPerKm(String(res.cust_per_km));
      setCustFreeKm(String(res.cust_free_km));
      setDeliveryGst(String(res.delivery_gst_percent));
      setCommission(String(res.commission_percent));
      setMaxStores(String(res.max_stores_per_order));
      setRadiusKm(String(res.multi_store_radius_km));
      setGapKm(String(res.multi_store_max_gap_km));
      setMultiEnabled(res.multi_store_enabled);
      setOptimizeBy(res.route_optimize_by);
      setStoreCommission(String(res.store_commission_percent));
      setCommissionGst(String(res.commission_gst_percent));
      setPgFee(String(res.pg_fee_percent));
      setGatewayGst(String(res.gateway_gst_percent));
      setTransferFee(String(res.transfer_fee));
      setTransferGst(String(res.transfer_fee_gst_percent));
      setRiderTds(String(res.rider_tds_percent));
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
          <span className="text-sm font-medium text-heading">GST on delivery fee %</span>
          <input type="number" min={0} max={50} step={0.01} value={deliveryGst} onChange={(e) => setDeliveryGst(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-heading">Sopzy commission % (from fee)</span>
          <input type="number" min={0} max={90} value={commission} onChange={(e) => setCommission(e.target.value)} className={field} />
        </label>
        <div className="rounded-lg bg-muted-bg p-3 text-sm text-heading">
          2 km trip: fee Rs.{feePreview(2)} + GST Rs.{gstPreview(2)} = Rs.{Math.round((feePreview(2) + gstPreview(2)) * 100) / 100}, rider Rs.{netPreview(2)} · 10 km trip: fee Rs.{feePreview(10)} + GST Rs.{gstPreview(10)} = Rs.{Math.round((feePreview(10) + gstPreview(10)) * 100) / 100}, rider Rs.{netPreview(10)}
        </div>
        <div className="rounded-xl border border-card-border p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-heading">Multi-store orders</h2>
            <p className="text-xs text-subtle mt-1">
              One rider can pick up from several nearby stores. The customer pays one delivery fee.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-heading">
            <input
              type="checkbox"
              checked={multiEnabled}
              onChange={(e) => setMultiEnabled(e.target.checked)}
            />
            Allow multi-store checkout
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-medium text-heading">Max stores</span>
              <input type="number" min={1} max={5} value={maxStores} onChange={(e) => setMaxStores(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">Customer radius (km)</span>
              <input type="number" min={0.5} step={0.5} value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">Max store gap (km)</span>
              <input type="number" min={0.5} step={0.5} value={gapKm} onChange={(e) => setGapKm(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">Optimize route by</span>
              <select value={optimizeBy} onChange={(e) => setOptimizeBy(e.target.value as "eta" | "distance")} className={field}>
                <option value="eta">Fastest ETA</option>
                <option value="distance">Shortest distance</option>
              </select>
            </label>
          </div>
        </div>
        <div className="rounded-xl border border-card-border p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-heading">Store settlement & payment gateway fee</h2>
            <p className="text-xs text-subtle mt-1">
              The gateway fee is added to the customer bill. It is not deducted from store or rider settlements.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-medium text-heading">Store commission %</span>
              <input type="number" min={0} max={90} value={storeCommission} onChange={(e) => setStoreCommission(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">GST on commission %</span>
              <input type="number" min={0} max={50} value={commissionGst} onChange={(e) => setCommissionGst(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">Payment gateway fee %</span>
              <input type="number" min={0} max={10} step={0.01} value={pgFee} onChange={(e) => setPgFee(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">Payment gateway fee GST %</span>
              <input type="number" min={0} max={50} step={0.01} value={gatewayGst} onChange={(e) => setGatewayGst(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">Transfer fee (Rs)</span>
              <input type="number" min={0} step={0.5} value={transferFee} onChange={(e) => setTransferFee(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">GST on transfer fee %</span>
              <input type="number" min={0} max={50} value={transferGst} onChange={(e) => setTransferGst(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-heading">Rider TDS %</span>
              <input type="number" min={0} max={30} step={0.1} value={riderTds} onChange={(e) => setRiderTds(e.target.value)} className={field} />
            </label>
          </div>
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
