import { ArrowRight } from "lucide-react";
import { appUrl } from "@/lib/domain";

export function CtaSection() {
  return (
    <section className="py-20 bg-navy">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h2 className="text-3xl font-bold text-white">
          Ready to Grow Your Business?
        </h2>
        <p className="mt-4 text-lg text-white/80 max-w-2xl mx-auto">
          Join store owners already using our platform to manage menus, orders, and sales online.
        </p>
        <a
          href={appUrl("/create-store?plan=basic")}
          className="mt-8 inline-flex items-center gap-2 px-8 py-3 bg-coral text-white font-semibold rounded-lg hover:bg-coral-hover transition-colors"
        >
          Get Started Free
          <ArrowRight size={16} />
        </a>
      </div>
    </section>
  );
}
