import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { appUrl } from "@/lib/domain";
import { usePublicPlans } from "@/lib/queries";
import type { SubscriptionPlan } from "@/types";
import type { ReactNode } from "react";

type BillingPeriod = "monthly" | "annually";

const FALLBACK_PLANS: SubscriptionPlan[] = [
  {
    _id: "fallback-basic",
    name: "Basic",
    slug: "basic",
    display_order: 0,
    monthly_price: 0,
    annual_price: 0,
    description: "For small stores just getting started",
    is_custom_pricing: false,
    highlighted: false,
    cta_text: "Start Free Trial",
    is_active: true,
    max_menu_items: 20,
    max_categories: 3,
    max_orders_per_month: 3000,
    has_bulk_import: false,
    has_analytics: false,
    has_export_reports: false,
    has_priority_support: false,
    has_custom_branding: false,
    has_api_access: false,
    features_display: [
      "14-day free trial",
      "Up to 20 menu items",
      "Up to 3 categories",
      "Up to 3,000 orders/month",
      "Order management + create orders",
      "Online store with payment gateway",
      "Email support",
    ],
  },
  {
    _id: "fallback-pro",
    name: "Pro",
    slug: "pro",
    display_order: 1,
    monthly_price: 999,
    annual_price: 9999,
    description: "For growing businesses",
    is_custom_pricing: false,
    highlighted: true,
    cta_text: "Get Started",
    is_active: true,
    max_menu_items: null,
    max_categories: null,
    max_orders_per_month: null,
    has_bulk_import: true,
    has_analytics: true,
    has_export_reports: true,
    has_priority_support: true,
    has_custom_branding: false,
    has_api_access: false,
    features_display: [
      "Unlimited menu items",
      "Unlimited categories",
      "Unlimited orders",
      "Order management + create orders",
      "Online store with payment gateway",
      "Bulk menu import",
      "Analytics dashboard",
      "Export sales reports",
      "Priority support",
    ],
  },
  {
    _id: "fallback-enterprise",
    name: "Enterprise",
    slug: "enterprise",
    display_order: 2,
    monthly_price: 0,
    annual_price: 0,
    description: "For large businesses and chains",
    is_custom_pricing: true,
    highlighted: false,
    cta_text: "Contact Us",
    is_active: true,
    max_menu_items: null,
    max_categories: null,
    max_orders_per_month: null,
    has_bulk_import: true,
    has_analytics: true,
    has_export_reports: true,
    has_priority_support: true,
    has_custom_branding: true,
    has_api_access: true,
    features_display: [
      "Everything in Pro",
      "Custom branding",
      "API access",
      "Custom integrations",
      "Dedicated account manager",
    ],
  },
];

export function PricingSection() {
  const [billing, setBilling] = useState<BillingPeriod>("annually");
  const { data: plans } = usePublicPlans();

  const tiers = Array.isArray(plans) && plans.length > 0 ? plans : FALLBACK_PLANS;

  function getPrice(plan: SubscriptionPlan): string {
    if (plan.is_custom_pricing) return "Custom";
    const price = billing === "monthly" ? plan.monthly_price : plan.annual_price;
    return price.toLocaleString();
  }

  function getPeriodLabel(plan: SubscriptionPlan): string {
    if (plan.is_custom_pricing) return "";
    return billing === "monthly" ? "/month" : "/year";
  }

  function getCtaLink(plan: SubscriptionPlan): string {
    if (plan.slug === "basic") return appUrl("/create-store?plan=basic");
    if (plan.slug === "enterprise") return "#contact";
    return appUrl(`/create-store?plan=${plan.slug}&billing=${billing}`);
  }

  function renderCtaButton(plan: SubscriptionPlan): ReactNode {
    const className = cn(
      "mt-8 block text-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors",
      plan.highlighted
        ? "bg-coral text-white hover:bg-coral-hover"
        : "bg-muted-bg text-heading hover:bg-gray-200"
    );

    return (
      <a href={getCtaLink(plan)} className={className}>
        {plan.cta_text}
      </a>
    );
  }

  return (
    <section id="pricing" className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-heading">Simple, Transparent Pricing</h2>
          <p className="mt-4 text-subtle max-w-2xl mx-auto">
            Choose the plan that fits your business
          </p>

          <div className="mt-8 inline-flex items-center rounded-lg bg-muted-bg p-1">
            <button
              onClick={() => setBilling("monthly")}
              className={cn(
                "px-5 py-2 text-sm font-medium rounded-md transition-colors",
                billing === "monthly"
                  ? "bg-white text-heading shadow-sm"
                  : "text-subtle hover:text-heading"
              )}
            >
              Monthly
            </button>
            <button
              onClick={() => setBilling("annually")}
              className={cn(
                "px-5 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-2",
                billing === "annually"
                  ? "bg-white text-heading shadow-sm"
                  : "text-subtle hover:text-heading"
              )}
            >
              Annually
              <span className="text-xs font-semibold text-success bg-green-50 px-2 py-0.5 rounded-full">
                Save 17%
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {tiers.map((plan) => (
            <div
              key={plan._id}
              className={cn(
                "rounded-xl p-8 border relative",
                plan.highlighted
                  ? "border-coral shadow-lg scale-105"
                  : "border-card-border"
              )}
            >
              {plan.highlighted && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-coral text-white text-xs font-semibold rounded-full">
                  Most Popular
                </div>
              )}
              <h3 className="text-lg font-semibold text-heading">{plan.name}</h3>
              <div className="mt-4 flex items-baseline gap-1">
                {getPrice(plan) !== "Custom" && <span className="text-sm text-subtle">Rs.</span>}
                <span className="text-4xl font-bold text-heading">{getPrice(plan)}</span>
                {getPeriodLabel(plan) && <span className="text-subtle">{getPeriodLabel(plan)}</span>}
              </div>
              <p className="mt-2 text-sm text-subtle">{plan.description}</p>
              <ul className="mt-6 space-y-3">
                {plan.features_display.map((feature) => (
                  <li key={feature} className="flex items-center gap-2 text-sm text-heading">
                    <Check size={16} className="text-success shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              {renderCtaButton(plan)}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
