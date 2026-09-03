import { UtensilsCrossed, ShoppingCart, ClipboardList, BarChart3, Store, FileSpreadsheet } from "lucide-react";

const features = [
  {
    icon: <UtensilsCrossed size={28} />,
    title: "QR Digital Menu",
    description: "Organize your menu with categories, set prices, and manage item availability with ease.",
  },
  {
    icon: <ShoppingCart size={28} />,
    title: "⁠Instant/Self Checkout",
    description: "Get a unique QR code and shop link. Customers scan, browse your menu, and place orders instantly.",
  },
  {
    icon: <ClipboardList size={28} />,
    title: "Point of Sale",
    description: "Create and manage walk-in orders from the admin panel with a streamlined checkout flow.",
  },
  {
    icon: <BarChart3 size={28} />,
    title: "Analytics Dashboard",
    description: "Track sales, orders, and revenue trends with interactive charts and real-time insights.",
  },
  {
    icon: <Store size={28} />,
    title: "Store Management",
    description: "Configure your store details, upload your logo, and set up payment gateway.",
  },
  {
    icon: <FileSpreadsheet size={28} />,
    title: "Sales Reports",
    description: "Generate detailed sales reports and export them to Excel for easy bookkeeping.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral mb-3">Features</p>
          <h2 className="text-3xl font-bold text-heading">
            Everything You Need to Sell More
          </h2>
          <p className="mt-4 text-subtle max-w-2xl mx-auto">
            Powerful tools to manage your menu, orders, and business
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="group relative p-6 bg-white rounded-xl border border-card-border hover:border-coral hover:shadow-xl hover:shadow-coral/10 hover:-translate-y-1 transition-all duration-300"
            >
              <div className="w-12 h-12 bg-coral-light rounded-lg flex items-center justify-center text-coral mb-4 transition-all duration-300 group-hover:bg-coral group-hover:text-white group-hover:scale-110 group-hover:rotate-3">
                {feature.icon}
              </div>
              <h3 className="text-lg font-semibold text-heading mb-2 transition-colors duration-300 group-hover:text-coral">{feature.title}</h3>
              <p className="text-sm text-subtle leading-relaxed">{feature.description}</p>
              <div className="pointer-events-none absolute inset-x-6 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-coral to-transparent scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-center" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
