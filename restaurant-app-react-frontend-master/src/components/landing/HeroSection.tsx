import { ArrowRight, TrendingUp, Bell, Sparkles } from "lucide-react";
import { appUrl } from "@/lib/domain";

export function HeroSection() {
  return (
    <section className="relative bg-navy pt-40 pb-32 lg:pt-48 lg:pb-40 lg:min-h-[760px] flex items-center overflow-hidden">
      {/* Dot grid pattern */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "26px 26px",
        }}
      />

      {/* Soft orange radial glows */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_30%,rgba(247,133,26,0.25),transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_75%,rgba(255,153,51,0.16),transparent_55%)]" />

      {/* Diagonal light streak */}
      <div className="pointer-events-none absolute -top-1/3 right-0 w-[60%] h-[140%] bg-gradient-to-bl from-coral/15 via-coral/5 to-transparent rotate-12 blur-3xl" />

      {/* Animated pulse orb */}
      <div className="pointer-events-none absolute top-32 left-[20%] w-40 h-40 bg-coral/25 rounded-full blur-3xl animate-pulse" />
      <div className="pointer-events-none absolute bottom-32 right-[10%] w-56 h-56 bg-[#ff9933]/15 rounded-full blur-3xl animate-pulse" style={{ animationDelay: "1s" }} />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="lg:flex lg:items-center lg:gap-16">
          <div className="text-center lg:text-left lg:w-1/2 lg:shrink-0">
            {/* Social proof badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 backdrop-blur-sm border border-white/10 text-xs font-medium text-gray-300 mb-6">
              <Sparkles size={14} className="text-coral" />
              <span>The all-in-one Store OS</span>
              <span className="w-px h-3 bg-white/20" />
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-coral opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-coral" />
              </span>
              <span>Trusted by 500+ stores</span>
            </div>

            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold text-white leading-[1.05] tracking-tight">
              <span className="block">Less Chaos.</span>
              <span className="block bg-gradient-to-r from-[#ef7102] via-coral to-[#ff9933] bg-clip-text text-transparent">
                More Sales.
              </span>
            </h1>

            {/* <p className="mt-6 text-base sm:text-lg font-medium text-gray-300">
              Sell Online. Sell In-Store. <span className="text-coral">All in One.</span>
            </p> */}

            <p className="mt-6 text-lg text-gray-300 max-w-2xl mx-auto lg:mx-0">
              The all-in-one platform for tea shops, restaurants, cafes and juice shops.
              Manage your menu, track orders, and grow your business.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
              <a
                href={appUrl("/create-store?plan=basic")}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-coral rounded-lg shadow-lg shadow-coral/30 hover:bg-coral-hover hover:shadow-coral/50 transition-all"
              >
                Get Started Free
                <ArrowRight size={16} />
              </a>
              <a
                href="#features"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white border border-white/20 rounded-lg hover:bg-white/5 hover:border-white/40 transition-colors"
              >
                Learn More
              </a>
            </div>

            {/* Stats row */}
            <div className="mt-10 flex items-center justify-center lg:justify-start gap-8 sm:gap-10">
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white">500+</p>
                <p className="text-xs text-gray-400 mt-1">Active Stores</p>
              </div>
              <div className="w-px h-10 bg-white/15" />
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white">10k+</p>
                <p className="text-xs text-gray-400 mt-1">Daily Orders</p>
              </div>
              <div className="w-px h-10 bg-white/15" />
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white">4.9★</p>
                <p className="text-xs text-gray-400 mt-1">Customer Rating</p>
              </div>
            </div>
          </div>

          <div className="relative hidden lg:flex lg:flex-1 items-center justify-end min-h-[600px]">
            {/* Glow behind */}
            <div className="absolute inset-0 bg-gradient-to-tr from-coral/20 to-transparent rounded-3xl blur-2xl" />

            {/* POS screen — back-left layer */}
            <img
              src="/admin_pos.png"
              alt="Point of sale"
              className="absolute top-2 left-0 z-10 w-[58%] rounded-xl shadow-2xl border border-white/10 -rotate-3 origin-bottom-right"
            />

            {/* Dashboard — primary, back-right */}
            <img
              src="/dashboard.png"
              alt="Store admin dashboard"
              className="relative z-20 max-h-[460px] w-auto rounded-2xl shadow-2xl border border-white/10 ml-auto rotate-2 origin-bottom-left"
            />

            {/* Customer storefront phone — front-bottom */}
            <div className="absolute left-8 -bottom-4 z-30 w-44 rounded-[2rem] bg-black p-1.5 shadow-2xl shadow-coral/40 ring-1 ring-white/10 -rotate-6">
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-12 h-1 bg-gray-700 rounded-full z-30" />
              <img
                src="/online_store.png"
                alt="Customer storefront"
                className="relative w-full rounded-[1.7rem] object-cover"
              />
            </div>

            {/* Floating card: Today's Sales */}
            <div className="absolute -right-2 -top-2 z-40 bg-white/95 backdrop-blur-sm rounded-xl shadow-2xl shadow-coral/20 px-4 py-3 animate-pulse" style={{ animationDuration: "3s" }}>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-coral-light rounded-lg flex items-center justify-center text-coral">
                  <TrendingUp size={18} />
                </div>
                <div>
                  <p className="text-[11px] text-subtle">Today's Sales</p>
                  <p className="text-base font-bold text-heading">₹24,580</p>
                </div>
                <span className="text-xs font-semibold text-success bg-green-50 px-1.5 py-0.5 rounded">+12.5%</span>
              </div>
            </div>

            {/* Floating card: New order */}
            <div className="absolute right-4 bottom-8 z-40 bg-white/95 backdrop-blur-sm rounded-xl shadow-2xl shadow-coral/20 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="relative w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center text-green-600">
                  <Bell size={18} />
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-coral rounded-full ring-2 ring-navy" />
                </div>
                <div>
                  <p className="text-[11px] text-subtle">New order received</p>
                  <p className="text-sm font-bold text-heading">Table #4 · ₹450</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
