import { useEffect, useState } from "react";
import { X, Loader2 } from "lucide-react";
import QRCode from "qrcode";
import { tspApi } from "@/lib/api";

// Dynamic per-bill QR. Customer scans, pays, we poll to COMPLETED.
// Toggle OFF anywhere = this dialog never opens (manual flow untouched).
export function TspQrDialog({ redirectUrl, payRef, pgOrderId, amount, orderLabel, onPaid, onClose }: {
  redirectUrl: string;
  payRef: string;
  pgOrderId: string;
  amount: number;
  orderLabel: string;
  onPaid: () => void;
  onClose: () => void;
}) {
  const [qr, setQr] = useState("");
  const [state, setState] = useState("PENDING");

  useEffect(() => {
    QRCode.toDataURL(redirectUrl, { width: 400, margin: 2 })
      .then(setQr)
      .catch(() => setQr(""));
  }, [redirectUrl]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-xs p-6 text-center space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="font-bold text-heading">Scan & Pay Rs. {amount}</p>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading"><X size={18} /></button>
        </div>
        <p className="text-xs text-subtle -mt-2">Order {orderLabel}{pgOrderId ? ` - mock ${pgOrderId}` : ""}</p>
        {qr
          ? <img src={qr} alt="Pay QR" className="w-56 h-56 mx-auto rounded-lg border border-card-border" />
          : <Loader2 size={24} className="animate-spin mx-auto" />}
        <p className="text-xs text-subtle">{state === "PENDING" ? "Waiting for payment..." : state}</p>
        <TspPoller payRef={payRef} onState={setState} onPaid={onPaid} />
        <button
          onClick={async () => {
            const m = redirectUrl.match(/[?&]ref=([^&]+)/);
            const ref = m ? decodeURIComponent(m[1]) : "";
            if (!ref) return;
            try {
              const s = await tspApi.status(ref);
              setState(s.state);
              if (s.state === "COMPLETED") onPaid();
              else if (s.state === "FAILED") setState("FAILED");
              else setState(`${s.state} — mock the QR above, then tap again`);
            } catch {
              setState("CHECK FAILED — backend awake?");
            }
          }}
          className="w-full py-2 rounded-lg border border-card-border text-xs font-bold text-heading hover:bg-muted-bg"
        >
          I've paid — check now
        </button>
      </div>
    </div>
  );
}

function TspPoller({ payRef, onState, onPaid }: {
  payRef: string;
  onState: (s: string) => void;
  onPaid: () => void;
}) {
  useEffect(() => {
    const ref = payRef;
    onState(ref ? `WATCHING ${ref}` : "NO REF FROM SERVER");
    if (!ref) return;
    let alive = true;
    let n = 0;
    const tick = async (): Promise<void> => {
      n++;
      try {
        const s = await tspApi.status(ref);
        if (!alive) return;
        if (s.state === "COMPLETED") {
          onState(s.state);
          onPaid();
          return;
        }
        if (s.state === "FAILED") {
          onState(s.state);
          return;
        }
        onState(`WATCHING ${ref} (#${n})`);
        setTimeout(() => { if (alive) void tick(); }, 3000);
      } catch (e: unknown) {
        if (!alive) return;
        const code = (e as { response?: { status?: number } })?.response?.status ?? "NET";
        onState(`POLL ${code} (#${n})`);
        setTimeout(() => { if (alive) void tick(); }, 5000);
      }
    };
    void tick();
    return () => { alive = false; };
  }, [payRef, onPaid, onState]);
  return null;
}
