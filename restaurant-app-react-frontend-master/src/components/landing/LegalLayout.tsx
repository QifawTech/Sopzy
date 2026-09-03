import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { LandingHeader } from "./LandingHeader";
import { LandingFooter } from "./LandingFooter";

export function LegalLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      <LandingHeader />
      <main className="flex-1 pt-20 pb-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
