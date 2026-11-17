import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSidebar } from "./SidebarContext";
import { roleHome, getRole } from "@/lib/permissions";
import { AdSlot } from "@/components/ads/AdSlot";

// Top-level sidebar destinations. No back needed here.
// Inner screens (detail, add, edit, settings) show the arrow.
const TOP_LEVEL_PATHS = new Set([
  "/store-admin/dashboard",
  "/store-admin/settlements",
  "/store-admin/orders",
  "/store-admin/create-order",
  "/store-admin/pages",
  "/store-admin/banners",
  "/store-admin/staff",
  "/store-admin/screens",
  "/store-admin/counter-orders",
  "/store-admin/live-tokens",
  "/store-admin/hall",
  "/store-admin/hall/desk",
  "/store-admin/hall/tokens",
  "/store-admin/hall/counters",
  "/restaurant/pos",
  "/restaurant/kot",
  "/admin/dashboard",
  "/admin/stores",
  "/admin/plans",
  "/admin/banners",
  "/admin/ads",
  "/admin/delivery-partners",
  "/admin/delivery-pay",
  "/admin/settlements",
]);

// Dynamic top screens (counter menu page). Details keep the arrow.
const TOP_LEVEL_PREFIXES = ["/store-admin/hall/counter/"];

interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
}

export function Breadcrumb({ items }: BreadcrumbProps) {
  const { collapsed, toggle } = useSidebar();
  const navigate = useNavigate();
  const location = useLocation();
  const showBack = !TOP_LEVEL_PATHS.has(location.pathname) &&
    !TOP_LEVEL_PREFIXES.some((p) => location.pathname.startsWith(p));

  const goBack = (): void => {
    // Direct link with no history: fall back to role home, not stuck.
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(roleHome(getRole()));
    }
  };

  return (
    <nav className="relative flex items-center gap-3 text-sm text-subtle mb-6">
      {showBack && (
        <button
          onClick={goBack}
          className="w-8 h-8 flex items-center justify-center rounded-full bg-white border border-card-border shadow-sm text-heading hover:bg-coral hover:border-coral hover:text-white transition-colors"
          title="Go back"
        >
          <ArrowLeft size={16} />
        </button>
      )}
      <button
        onClick={toggle}
        className="p-1.5 rounded-md hover:bg-gray-200 transition-colors"
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? (
          <PanelLeftOpen size={18} className="text-gray-600" />
        ) : (
          <PanelLeftClose size={18} className="text-gray-600" />
        )}
      </button>
      <div className="w-px h-5 bg-gray-300" />
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight size={14} />}
          {item.path ? (
            <Link to={item.path} className="hover:text-heading transition-colors">
              {item.label}
            </Link>
          ) : (
            <span className="text-heading font-medium">{item.label}</span>
          )}
        </span>
      ))}
      <AdSlot
        slot="top"
        variant="top"
        className="absolute left-1/2 top-1/2 z-10 hidden w-[688px] -translate-x-1/2 -translate-y-1/2 min-[1350px]:block"
      />
    </nav>
  );
}
