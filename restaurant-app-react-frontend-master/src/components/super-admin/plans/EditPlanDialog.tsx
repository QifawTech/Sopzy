import { useState, useEffect } from "react";
import { X, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { planApi } from "@/lib/api";
import type { SubscriptionPlan } from "@/types";

interface EditPlanDialogProps {
  isOpen: boolean;
  plan: SubscriptionPlan | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditPlanDialog({ isOpen, plan, onClose, onSuccess }: EditPlanDialogProps) {
  const isEditing = !!plan;
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [displayOrder, setDisplayOrder] = useState(0);
  const [monthlyPrice, setMonthlyPrice] = useState(0);
  const [annualPrice, setAnnualPrice] = useState(0);
  const [description, setDescription] = useState("");
  const [isCustomPricing, setIsCustomPricing] = useState(false);
  const [highlighted, setHighlighted] = useState(false);
  const [ctaText, setCtaText] = useState("Get Started");
  const [isActive, setIsActive] = useState(true);
  const [maxMenuItems, setMaxMenuItems] = useState<number | null>(null);
  const [maxCategories, setMaxCategories] = useState<number | null>(null);
  const [maxOrdersPerMonth, setMaxOrdersPerMonth] = useState<number | null>(null);
  const [hasBulkImport, setHasBulkImport] = useState(false);
  const [hasAnalytics, setHasAnalytics] = useState(false);
  const [hasExportReports, setHasExportReports] = useState(false);
  const [hasPrioritySupport, setHasPrioritySupport] = useState(false);
  const [hasCustomBranding, setHasCustomBranding] = useState(false);
  const [hasApiAccess, setHasApiAccess] = useState(false);
  const [featuresDisplay, setFeaturesDisplay] = useState<string[]>([]);
  const [newFeature, setNewFeature] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (plan) {
      setName(plan.name);
      setSlug(plan.slug);
      setDisplayOrder(plan.display_order);
      setMonthlyPrice(plan.monthly_price);
      setAnnualPrice(plan.annual_price);
      setDescription(plan.description);
      setIsCustomPricing(plan.is_custom_pricing);
      setHighlighted(plan.highlighted);
      setCtaText(plan.cta_text);
      setIsActive(plan.is_active);
      setMaxMenuItems(plan.max_menu_items);
      setMaxCategories(plan.max_categories);
      setMaxOrdersPerMonth(plan.max_orders_per_month);
      setHasBulkImport(plan.has_bulk_import);
      setHasAnalytics(plan.has_analytics);
      setHasExportReports(plan.has_export_reports);
      setHasPrioritySupport(plan.has_priority_support);
      setHasCustomBranding(plan.has_custom_branding);
      setHasApiAccess(plan.has_api_access);
      setFeaturesDisplay([...plan.features_display]);
    } else {
      setName("");
      setSlug("");
      setDisplayOrder(0);
      setMonthlyPrice(0);
      setAnnualPrice(0);
      setDescription("");
      setIsCustomPricing(false);
      setHighlighted(false);
      setCtaText("Get Started");
      setIsActive(true);
      setMaxMenuItems(null);
      setMaxCategories(null);
      setMaxOrdersPerMonth(null);
      setHasBulkImport(false);
      setHasAnalytics(false);
      setHasExportReports(false);
      setHasPrioritySupport(false);
      setHasCustomBranding(false);
      setHasApiAccess(false);
      setFeaturesDisplay([]);
      setNewFeature("");
    }
  }, [plan, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsLoading(true);
    const payload = {
      name,
      slug,
      display_order: displayOrder,
      monthly_price: monthlyPrice,
      annual_price: annualPrice,
      description,
      is_custom_pricing: isCustomPricing,
      highlighted,
      cta_text: ctaText,
      is_active: isActive,
      max_menu_items: maxMenuItems,
      max_categories: maxCategories,
      max_orders_per_month: maxOrdersPerMonth,
      has_bulk_import: hasBulkImport,
      has_analytics: hasAnalytics,
      has_export_reports: hasExportReports,
      has_priority_support: hasPrioritySupport,
      has_custom_branding: hasCustomBranding,
      has_api_access: hasApiAccess,
      features_display: featuresDisplay,
    };
    try {
      if (isEditing) {
        await planApi.update(plan._id, payload);
        toast.success("Plan updated successfully");
      } else {
        await planApi.create(payload);
        toast.success("Plan created successfully");
      }
      onSuccess();
      onClose();
    } catch {
      toast.error(isEditing ? "Failed to update plan" : "Failed to create plan");
    } finally {
      setIsLoading(false);
    }
  };

  const addFeature = (): void => {
    if (newFeature.trim()) {
      setFeaturesDisplay([...featuresDisplay, newFeature.trim()]);
      setNewFeature("");
    }
  };

  const removeFeature = (index: number): void => {
    setFeaturesDisplay(featuresDisplay.filter((_, i) => i !== index));
  };

  const inputClass =
    "w-full px-3 py-2 text-sm border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-card-border sticky top-0 bg-white rounded-t-xl z-10">
          <h2 className="text-lg font-semibold text-heading">
            {isEditing ? "Edit Plan" : "Create Plan"}
          </h2>
          <button onClick={onClose} className="p-1 text-subtle hover:text-heading">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-6">
          {/* Basic Info */}
          <div>
            <h3 className="text-sm font-semibold text-heading mb-3 uppercase tracking-wider">
              Basic Info
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="e.g. Pro"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">Slug</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  required
                  placeholder="e.g. pro"
                  className={inputClass}
                />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-heading mb-1.5">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. For growing businesses"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">Display Order</label>
                <input
                  type="number"
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 0)}
                  min={0}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">CTA Text</label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="e.g. Get Started"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Pricing */}
          <div>
            <h3 className="text-sm font-semibold text-heading mb-3 uppercase tracking-wider">
              Pricing
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">
                  Monthly Price (Rs.)
                </label>
                <input
                  type="number"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(parseInt(e.target.value) || 0)}
                  min={0}
                  disabled={isCustomPricing}
                  className={`${inputClass} disabled:bg-gray-50 disabled:text-subtle`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">
                  Annual Price (Rs.)
                </label>
                <input
                  type="number"
                  value={annualPrice}
                  onChange={(e) => setAnnualPrice(parseInt(e.target.value) || 0)}
                  min={0}
                  disabled={isCustomPricing}
                  className={`${inputClass} disabled:bg-gray-50 disabled:text-subtle`}
                />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="checkbox"
                id="custom-pricing"
                checked={isCustomPricing}
                onChange={(e) => setIsCustomPricing(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300"
              />
              <label htmlFor="custom-pricing" className="text-sm text-heading">
                Custom pricing (shows &quot;Custom&quot; instead of amount)
              </label>
            </div>
          </div>

          {/* Limits */}
          <div>
            <h3 className="text-sm font-semibold text-heading mb-3 uppercase tracking-wider">
              Limits
            </h3>
            <div className="space-y-3">
              {[
                {
                  label: "Max Menu Items",
                  value: maxMenuItems,
                  setter: setMaxMenuItems,
                  id: "max-menu",
                },
                {
                  label: "Max Categories",
                  value: maxCategories,
                  setter: setMaxCategories,
                  id: "max-cat",
                },
                {
                  label: "Max Orders / Month",
                  value: maxOrdersPerMonth,
                  setter: setMaxOrdersPerMonth,
                  id: "max-orders",
                },
              ].map(({ label, value, setter, id }) => (
                <div key={id} className="flex items-center gap-4">
                  <div className="w-40 shrink-0">
                    <span className="text-sm font-medium text-heading">{label}</span>
                  </div>
                  <div className="flex items-center gap-3 flex-1">
                    <input
                      type="checkbox"
                      id={`${id}-unlimited`}
                      checked={value === null}
                      onChange={(e) => setter(e.target.checked ? null : 10)}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                    <label htmlFor={`${id}-unlimited`} className="text-sm text-subtle">
                      Unlimited
                    </label>
                    {value !== null && (
                      <input
                        type="number"
                        value={value}
                        onChange={(e) => setter(parseInt(e.target.value) || 1)}
                        min={1}
                        className={`${inputClass} w-28`}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Feature Toggles */}
          <div>
            <h3 className="text-sm font-semibold text-heading mb-3 uppercase tracking-wider">
              Feature Toggles
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Bulk Import", checked: hasBulkImport, setter: setHasBulkImport, id: "bulk" },
                { label: "Analytics", checked: hasAnalytics, setter: setHasAnalytics, id: "analytics" },
                {
                  label: "Export Reports",
                  checked: hasExportReports,
                  setter: setHasExportReports,
                  id: "export",
                },
                {
                  label: "Priority Support",
                  checked: hasPrioritySupport,
                  setter: setHasPrioritySupport,
                  id: "priority",
                },
                {
                  label: "Custom Branding",
                  checked: hasCustomBranding,
                  setter: setHasCustomBranding,
                  id: "branding",
                },
                { label: "API Access", checked: hasApiAccess, setter: setHasApiAccess, id: "api" },
              ].map(({ label, checked, setter, id }) => (
                <div key={id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id={`feature-${id}`}
                    checked={checked}
                    onChange={(e) => setter(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <label htmlFor={`feature-${id}`} className="text-sm text-heading">
                    {label}
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div>
            <h3 className="text-sm font-semibold text-heading mb-3 uppercase tracking-wider">
              Display
            </h3>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="plan-active"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300"
                />
                <label htmlFor="plan-active" className="text-sm text-heading">
                  Active
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="plan-highlighted"
                  checked={highlighted}
                  onChange={(e) => setHighlighted(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300"
                />
                <label htmlFor="plan-highlighted" className="text-sm text-heading">
                  Highlighted (Most Popular)
                </label>
              </div>
            </div>
          </div>

          {/* Display Features */}
          <div>
            <h3 className="text-sm font-semibold text-heading mb-3 uppercase tracking-wider">
              Pricing Card Features
            </h3>
            <p className="text-xs text-subtle mb-3">
              These bullet points are displayed on the pricing card.
            </p>
            <div className="space-y-2">
              {featuresDisplay.map((feature, index) => (
                <div key={index} className="flex items-center gap-2">
                  <span className="flex-1 text-sm text-heading bg-gray-50 px-3 py-2 rounded-lg">
                    {feature}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFeature(index)}
                    className="p-1.5 text-subtle hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFeature}
                  onChange={(e) => setNewFeature(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addFeature();
                    }
                  }}
                  placeholder="Add a feature bullet..."
                  className={`${inputClass} flex-1`}
                />
                <button
                  type="button"
                  onClick={addFeature}
                  disabled={!newFeature.trim()}
                  className="p-2 bg-coral text-white rounded-lg hover:bg-coral-hover disabled:opacity-30 transition-colors"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading || !name || !slug}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-coral text-white font-medium rounded-lg hover:bg-coral-hover disabled:opacity-50 transition-colors"
          >
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
            {isLoading ? "Saving..." : isEditing ? "Save Changes" : "Create Plan"}
          </button>
        </form>
      </div>
    </div>
  );
}
