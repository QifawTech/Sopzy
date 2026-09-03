import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { appUrl } from "@/lib/domain";
import { BrandLogo } from "@/components/shared/BrandLogo";

interface LandingHeaderProps {
  overlayMode?: boolean;
}

export function LandingHeader({ overlayMode = false }: LandingHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!overlayMode) return;
    const onScroll = (): void => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlayMode]);

  const handleLogoClick = (): void => {
    navigate("/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isTransparent = overlayMode && !scrolled;

  return (
    <header
      className=
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300 bg-white/95 backdrop-blur border-b border-card-border"
    >
    {/* <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        isTransparent
          ? "bg-black/20 backdrop-blur-md border-b border-white/5"
          : "bg-white/95 backdrop-blur border-b border-card-border",
      )}
    > */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <button onClick={handleLogoClick} className="flex items-center cursor-pointer">
            <BrandLogo variant={isTransparent ? "light" : "default"} height={40} />
          </button>

          <nav className="hidden md:flex items-center gap-8">
            <a
              href="/#features"
              className={cn(
                "text-sm font-medium transition-colors",
                isTransparent ? "text-black hover:text-coral" : "text-subtle hover:text-heading",
              )}
            >
              Features
            </a>
            <a
              href="/#how-it-works"
              className={cn(
                "text-sm font-medium transition-colors",
                isTransparent ? "text-black hover:text-coral" : "text-subtle hover:text-heading",
              )}
            >
              How It Works
            </a>
            <a
              href="/#contact"
              className={cn(
                "text-sm font-medium transition-colors",
                isTransparent ? "text-black hover:text-coral" : "text-subtle hover:text-heading",
              )}
            >
              Contact
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <a
              href={appUrl("/login")}
              className={cn(
                "px-4 py-2 text-sm font-medium transition-colors",
                isTransparent ? "text-black hover:text-coral" : "text-subtle hover:text-heading",
              )}
            >
              Login
            </a>
            <a
              href={appUrl("/create-store?plan=basic")}
              className="px-4 py-2.5 text-sm font-medium text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors"
            >
              Register
            </a>
          </div>

          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className={cn("md:hidden p-2", isTransparent ? "text-white" : "text-subtle")}
          >
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      <div className={cn("md:hidden border-t border-card-border bg-white", mobileOpen ? "block" : "hidden")}>
        <div className="px-4 py-4 space-y-3">
          <a href="/#features" onClick={() => setMobileOpen(false)} className="block text-sm text-subtle hover:text-heading">Features</a>
          <a href="/#how-it-works" onClick={() => setMobileOpen(false)} className="block text-sm text-subtle hover:text-heading">How It Works</a>
          <a href="/#pricing" onClick={() => setMobileOpen(false)} className="block text-sm text-subtle hover:text-heading">Pricing</a>
          <a href="/#contact" onClick={() => setMobileOpen(false)} className="block text-sm text-subtle hover:text-heading">Contact</a>
          <div className="pt-3 border-t border-card-border flex flex-col gap-2">
            <a href={appUrl("/login")} className="block text-center px-4 py-2 text-sm font-medium text-heading border border-card-border rounded-lg">Login</a>
            <a href={appUrl("/create-store?plan=basic")} className="block text-center px-4 py-2.5 text-sm font-medium text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors">Try Free</a>
          </div>
        </div>
      </div>
    </header>
  );
}
