import { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Loader2, Check, X } from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";

// PhonePe returns here after pay. Polls public state, shows result.
// Token shown only after success. Gives up after ~2 min, links back.
const MAX_POLLS = 40;

export default function TspReturnPage() {
  const [params] = useSearchParams();
  const ref = params.get("ref") ?? "";
  const fromApp = params.get("app") === "1";
  const [state, setState] = useState("PENDING");
  const [bill, setBill] = useState<{ token: string; total: number; hall?: string } | null>(null);
  const [order, setOrder] = useState<{ label: string; total: number } | null>(null);
  const [hallId, setHallId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const polls = useRef(0);

  useEffect(() => {
    if (!ref) {
      setState("UNKNOWN");
      return;
    }
    polls.current = 0;
    const base = import.meta.env.VITE_API_BASE_URL as string;
    let alive = true;
    const tick = async (): Promise<void> => {
      try {
        polls.current += 1;
        const r = await fetch(`${base}/tsp/guest-status/${encodeURIComponent(ref)}`);
        const body = (await r.json()) as { state?: string; hall?: string; store?: string };
        if (!alive) return;
        if (body.hall) setHallId(body.hall);
        if (body.store) setStoreId(body.store);
        const s = (body.state ?? "PENDING").toUpperCase();
        setState(s);
        if (s === "COMPLETED") {
          try {
            if (body.store) {
              const or = await fetch(`${base}/tsp/guest-order/${encodeURIComponent(ref)}`);
              if (or.ok) {
                const o = (await or.json()) as { order_id?: string; order_ids?: string[]; total: number; store?: string };
                const label = o.order_id ?? (o.order_ids ?? []).join(", ");
                setOrder({ label, total: o.total });
                if (o.store) setStoreId(o.store);
              }
            } else {
              const br = await fetch(`${base}/tsp/guest-bill/${encodeURIComponent(ref)}`);
              if (br.ok) {
                const b = (await br.json()) as { token: string; total: number; hall?: string };
                setBill(b);
                if (b.hall) setHallId(b.hall);
              }
            }
          } catch {
            // token shows on retry
          }
          return;
        }
        if (s === "FAILED" || polls.current >= MAX_POLLS) {
          if (polls.current >= MAX_POLLS && s !== "FAILED") setState("TIMEOUT");
          return;
        }
        setTimeout(() => { if (alive) void tick(); }, 3000);
      } catch {
        if (polls.current >= MAX_POLLS) {
          if (alive) setState("TIMEOUT");
          return;
        }
        setTimeout(() => { if (alive) void tick(); }, 5000);
      }
    };
    void tick();
    return () => { alive = false; };
  }, [ref, retryKey]);

  const backTo = hallId ? `/hall/${hallId}` : storeId ? `/shop/${storeId}` : "/";

  return (
    <div className="min-h-screen bg-muted-bg flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-8 max-w-sm w-full text-center space-y-3">
        <BrandLogo height={36} />
        {state === "COMPLETED" ? (
          <>
            <div className="w-16 h-16 mx-auto rounded-full bg-green-500 flex items-center justify-center">
              <Check size={32} className="text-white" />
            </div>
            <p className="text-xl font-extrabold text-heading">Payment done</p>
            {order ? (
              <>
                {fromApp ? (
                  <p className="text-sm text-subtle">Order placed! Track it in the app.</p>
                ) : (
                  <p className="text-sm text-subtle">Show at counter</p>
                )}
                <p className="text-base font-extrabold text-heading break-all">{order.label}</p>
                <p className="text-lg font-bold text-heading">Rs. {order.total}</p>
              </>
            ) : bill ? (
              <>
                <p className="text-sm text-subtle">Show at counter</p>
                <p className="text-5xl font-extrabold text-heading">{bill.token}</p>
                <p className="text-lg font-bold text-heading">Rs. {bill.total}</p>
              </>
            ) : (
              <>
                <p className="text-sm text-subtle">Loading token...</p>
                <p className="text-xs text-subtle break-all">{ref}</p>
                <button
                  onClick={() => { setRetryKey((k) => k + 1); }}
                  className="mt-1 px-5 py-2.5 bg-coral text-white text-sm font-bold rounded-lg"
                >
                  Retry
                </button>
              </>
            )}
          </>
        ) : state === "FAILED" || state === "TIMEOUT" ? (
          <>
            <div className="w-16 h-16 mx-auto rounded-full bg-red-500 flex items-center justify-center">
              <X size={32} className="text-white" />
            </div>
            <p className="text-xl font-extrabold text-heading">
              {state === "FAILED" ? "Payment failed" : "Still waiting"}
            </p>
            <p className="text-sm text-subtle">
              {state === "FAILED"
                ? "No money taken. Try again."
                : "No confirmation yet. Pay at desk with your items ready, or retry."}
            </p>
          </>
        ) : (
          <>
            <Loader2 size={32} className="animate-spin mx-auto text-heading" />
            <p className="text-lg font-bold text-heading">Checking payment...</p>
            <p className="text-xs text-subtle break-all">{ref}</p>
            <button
              onClick={() => { setState("PENDING"); setRetryKey((k) => k + 1); }}
              className="mt-1 px-5 py-2.5 bg-coral text-white text-sm font-bold rounded-lg"
            >
              Retry
            </button>
          </>
        )}
        {fromApp ? (
          <p className="block pt-2 text-sm font-semibold text-subtle">
            Close this page and return to the Sopzy app — your order is tracking there.
          </p>
        ) : (
        <Link to={backTo} className="block pt-2 text-sm font-semibold text-coral">
          {hallId ? "Back to food court" : storeId ? "Back to shop" : "Back to home"}
        </Link>
        )}
      </div>
    </div>
  );
}
