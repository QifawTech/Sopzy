import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "sopzy_splash_shown";
const FADE_MS = 600;
const VISIBLE_MS = 1800;

type Phase = "enter" | "visible" | "exit";

export function SopzySplash() {
  const [mounted, setMounted] = useState(() => sessionStorage.getItem(STORAGE_KEY) !== "1");
  const [phase, setPhase] = useState<Phase>("enter");

  useEffect(() => {
    if (!mounted) return;
    sessionStorage.setItem(STORAGE_KEY, "1");

    const raf = requestAnimationFrame(() => setPhase("visible"));
    const exitTimer = setTimeout(() => setPhase("exit"), FADE_MS + VISIBLE_MS);
    const unmountTimer = setTimeout(() => setMounted(false), FADE_MS + VISIBLE_MS + FADE_MS);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(exitTimer);
      clearTimeout(unmountTimer);
    };
  }, [mounted]);

  if (!mounted) return null;

  const showing = phase === "visible";

  return (
    <div
      className={cn(
        "fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm transition-opacity ease-out",
        showing ? "opacity-100" : "opacity-0"
      )}
      style={{ transitionDuration: `${FADE_MS}ms` }}
      aria-hidden={!showing}
    >
      <div
        className={cn(
          "bg-white rounded-2xl shadow-2xl px-10 py-8 text-center transition-all ease-out",
          showing ? "opacity-100 scale-100" : "opacity-0 scale-50"
        )}
        style={{ transitionDuration: `${FADE_MS}ms` }}
      >
        <p className="text-[11px] font-medium text-subtle uppercase tracking-[0.2em] mb-3">
          Powered by
        </p>
        <BrandLogo height={42} />
      </div>
    </div>
  );
}
