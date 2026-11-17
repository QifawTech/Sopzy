import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Copy, Gift, Share2 } from "lucide-react";
import { toast } from "sonner";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

export default function RiderJoinPage() {
  const [params] = useSearchParams();
  const code = (params.get("ref") || "").trim().toUpperCase();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = "Join Sopzy Rider";
  }, []);

  const copyCode = async (): Promise<void> => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success("Referral code copied");
    setTimeout(() => setCopied(false), 2000);
  };

  const share = async (): Promise<void> => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join Sopzy Rider",
          text: code ? `Use my referral code ${code} when you register.` : undefined,
          url,
        });
        return;
      } catch {
        // fall through to copy
      }
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  };

  return (
    <div className="min-h-screen bg-muted-bg flex flex-col">
      <LandingHeader />
      <main className="flex-1 pt-24 pb-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <span className="inline-flex items-center gap-2 rounded-full bg-coral/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-coral">
              <Gift size={14} /> Refer & Earn
            </span>
            <h1 className="mt-4 text-3xl sm:text-4xl font-bold text-heading">
              Ride with Sopzy. Earn more.
            </h1>
            <p className="mt-3 text-subtle max-w-xl mx-auto">
              Register as a delivery rider, complete the required deliveries, and the
              rider who invited you earns a bonus.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-card-border bg-white p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-subtle">
                Referral code
              </p>
              {code ? (
                <>
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-coral/40 bg-coral/5 px-4 py-4">
                    <span className="flex-1 text-2xl font-bold tracking-[0.18em] text-heading">
                      {code}
                    </span>
                    <button
                      onClick={copyCode}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-coral px-3 py-2 text-xs font-semibold text-white hover:bg-coral-hover"
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-subtle">
                    Enter this code in the referral field when you register in the
                    Sopzy Rider app.
                  </p>
                </>
              ) : (
                <p className="mt-3 text-sm text-subtle">
                  No referral code in this link. You can still register as a Sopzy
                  rider — contact our team for the app.
                </p>
              )}
              <button
                onClick={share}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-card-border px-4 py-2.5 text-sm font-semibold text-heading hover:bg-muted-bg"
              >
                <Share2 size={16} /> Share this page
              </button>
            </div>

            <div className="rounded-2xl border border-card-border bg-white p-6">
              <h2 className="text-lg font-bold text-heading">How to join</h2>
              <ol className="mt-4 space-y-4">
                {[
                  "Get the Sopzy Rider app from the Sopzy team.",
                  "Create your rider account and add your documents.",
                  code
                    ? `Enter the code ${code} in the referral field.`
                    : "Enter your inviter's code in the referral field.",
                  "Complete your first deliveries and start earning.",
                ].map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-coral/10 text-xs font-bold text-coral">
                      {index + 1}
                    </span>
                    <span className="text-sm text-subtle">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="mt-10 rounded-2xl bg-heading p-7 text-center">
            <h2 className="text-xl font-bold text-white">Need the rider app?</h2>
            <p className="mt-2 text-sm text-white/70">
              The Sopzy Rider app is not on the app stores yet. Contact our team to
              get the app and finish registration.
            </p>
            <a
              href="/#contact"
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-coral px-6 py-3 text-sm font-semibold text-white hover:bg-coral-hover"
            >
              Contact Sopzy
            </a>
          </div>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
