import { useEffect, useState } from "react";
import { Loader2, Printer, Unplug, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { storeApi } from "@/lib/api";
import { getRole } from "@/lib/permissions";
import {
  printReceipt,
  getPrinterWidth,
  setPrinterWidth,
  getConnectionMode,
  setConnectionMode,
  connectSerial,
  disconnectSerial,
  reconnectSerial,
  connectBluetooth,
  disconnectBluetooth,
  reconnectBluetooth,
  isWebSerialSupported,
  isWebBluetoothSupported,
} from "@/lib/printer";
import type { ConnectionMode } from "@/lib/printer";
import { buildEscPosReceipt, buildHtmlReceipt } from "@/lib/receipt";
import { cn } from "@/lib/utils";

export default function PrinterSettingsPage() {
  const storeId = localStorage.getItem("store_id") || "";
  const role = getRole();
  const [allowed, setAllowed] = useState(role !== "captain");
  const [serialConnected, setSerialConnected] = useState(false);
  const [btConnected, setBtConnected] = useState(false);
  const [printerLoading, setPrinterLoading] = useState(false);
  const [printerWidth, setPrinterWidthState] = useState(getPrinterWidth());
  const [connMode, setConnMode] = useState<ConnectionMode>(getConnectionMode());

  useEffect(() => {
    if (!storeId) return;
    storeApi.getById(storeId).then((s) => {
      if (role === "captain") setAllowed(!!s.allow_captain_print);
      try { localStorage.setItem("store", JSON.stringify(s)); } catch { /* ignore */ }
    }).catch(() => {});
    const mode = getConnectionMode();
    setConnMode(mode);
    if (mode === "serial" && isWebSerialSupported()) {
      reconnectSerial().then((ok) => setSerialConnected(ok)).catch(() => {});
    }
    if (mode === "bluetooth" && isWebBluetoothSupported()) {
      reconnectBluetooth().then((ok) => setBtConnected(ok)).catch(() => {});
    }
  }, [storeId, role]);

  const handleConnModeChange = (mode: ConnectionMode): void => {
    setConnectionMode(mode);
    setConnMode(mode);
  };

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

  const handleWidthChange = (width: "80mm" | "58mm"): void => {
    setPrinterWidth(width);
    setPrinterWidthState(width);
  };

  const handleTestPrint = async (): Promise<void> => {
    try {
      const testData = {
        storeName: localStorage.getItem("store_name") || "Test Store",
        orderId: "TEST-001",
        items: [
          { item_id: "1", item_name: "Sample Item 1", item_price: 100, quantity: 2, row_total: 200 },
          { item_id: "2", item_name: "Sample Item 2", item_price: 50, quantity: 1, row_total: 50 },
        ],
        total: 250,
        date: new Date().toLocaleString("en-IN"),
      };
      await printReceipt(buildEscPosReceipt(testData), buildHtmlReceipt(testData));
      toast.success("Test receipt sent to printer");
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="mx-auto space-y-6">
      <Breadcrumb items={[{ label: localStorage.getItem("store_name") || "Store" }, { label: "Printer Settings" }]} />
      <div>
        <h1 className="text-2xl font-semibold text-heading">Printer Settings</h1>
        <p className="text-sm text-subtle mt-1">Saved on this device only. Pair once, then bills print direct.</p>
      </div>

      {!allowed && (
        <div className="flex items-start gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <AlertCircle size={20} className="text-yellow-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-heading">Captain printing is off</p>
            <p className="text-xs text-subtle mt-1">Ask admin to turn on Captain Printing in Account &gt; Printer.</p>
          </div>
        </div>
      )}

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
                disabled={!allowed}
                className={cn(
                  "px-4 py-3 text-sm font-medium rounded-lg border transition-colors text-left disabled:opacity-50",
                  connMode === "bluetooth"
                    ? "bg-heading text-white border-heading"
                    : "border-card-border text-heading hover:bg-muted-bg"
                )}
              >
                Bluetooth
                <span className={cn("block text-xs mt-0.5", connMode === "bluetooth" ? "opacity-70" : "text-subtle")}>Auto-print via Bluetooth</span>
              </button>
              <button
                onClick={() => handleConnModeChange("serial")}
                disabled={!allowed}
                className={cn(
                  "px-4 py-3 text-sm font-medium rounded-lg border transition-colors text-left disabled:opacity-50",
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
                disabled={!allowed}
                className={cn(
                  "px-4 py-3 text-sm font-medium rounded-lg border transition-colors text-left disabled:opacity-50",
                  connMode === "browser"
                    ? "bg-heading text-white border-heading"
                    : "border-card-border text-heading hover:bg-muted-bg"
                )}
              >
                Browser Print
                <span className={cn("block text-xs mt-0.5", connMode === "browser" ? "opacity-70" : "text-subtle")}>Shows print dialog</span>
              </button>
            </div>
          </div>

          {connMode === "bluetooth" && (
            !isWebBluetoothSupported() ? (
              <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle size={20} className="text-danger shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-heading">Web Bluetooth not supported</p>
                  <p className="text-xs text-subtle mt-1">Use Chrome or Edge. Or switch to Browser Print.</p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 p-4 rounded-lg border border-card-border">
                {btConnected ? <CheckCircle2 size={20} className="text-success shrink-0 mt-0.5" /> : <AlertCircle size={20} className="text-subtle shrink-0 mt-0.5" />}
                <div className="flex-1">
                  <p className="text-sm font-medium text-heading">{btConnected ? "Bluetooth Printer Connected" : "No Bluetooth Printer Connected"}</p>
                  <p className="text-xs text-subtle mt-1">{btConnected ? "Receipts will auto-print." : "Keep printer ON with Bluetooth enabled."}</p>
                </div>
                {btConnected ? (
                  <button onClick={handleDisconnectBluetooth} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-danger border border-danger/30 rounded-lg hover:bg-red-50 transition-colors">
                    <Unplug size={14} /> Disconnect
                  </button>
                ) : (
                  <button onClick={handleConnectBluetooth} disabled={printerLoading || !allowed} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-coral rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
                    {printerLoading ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />} {printerLoading ? "Connecting..." : "Connect Printer"}
                  </button>
                )}
              </div>
            )
          )}

          {connMode === "serial" && (
            !isWebSerialSupported() ? (
              <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle size={20} className="text-danger shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-heading">Web Serial not supported</p>
                  <p className="text-xs text-subtle mt-1">Use Chrome or Edge. Or switch to Browser Print.</p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 p-4 rounded-lg border border-card-border">
                {serialConnected ? <CheckCircle2 size={20} className="text-success shrink-0 mt-0.5" /> : <AlertCircle size={20} className="text-subtle shrink-0 mt-0.5" />}
                <div className="flex-1">
                  <p className="text-sm font-medium text-heading">{serialConnected ? "Serial Printer Connected" : "No Serial Printer Connected"}</p>
                  <p className="text-xs text-subtle mt-1">{serialConnected ? "Receipts will auto-print." : "Connect via COM/Serial port."}</p>
                </div>
                {serialConnected ? (
                  <button onClick={handleDisconnectSerial} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-danger border border-danger/30 rounded-lg hover:bg-red-50 transition-colors">
                    <Unplug size={14} /> Disconnect
                  </button>
                ) : (
                  <button onClick={handleConnectSerial} disabled={printerLoading || !allowed} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-coral rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors">
                    {printerLoading ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />} {printerLoading ? "Connecting..." : "Connect Printer"}
                  </button>
                )}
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
                  printerWidth === "80mm" ? "bg-heading text-white border-heading" : "border-card-border text-heading hover:bg-muted-bg"
                )}
              >
                80mm
                <span className="block text-xs mt-0.5 opacity-70">Standard (48 chars)</span>
              </button>
              <button
                onClick={() => handleWidthChange("58mm")}
                className={cn(
                  "flex-1 px-4 py-3 text-sm font-medium rounded-lg border transition-colors",
                  printerWidth === "58mm" ? "bg-heading text-white border-heading" : "border-card-border text-heading hover:bg-muted-bg"
                )}
              >
                58mm
                <span className="block text-xs mt-0.5 opacity-70">Compact (32 chars)</span>
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleTestPrint}
              disabled={!allowed || (connMode === "serial" && !serialConnected) || (connMode === "bluetooth" && !btConnected)}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-heading border border-card-border rounded-lg hover:bg-muted-bg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Printer size={14} /> Print Test Receipt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
