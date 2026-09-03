import { Link } from "react-router-dom";
import { ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSidebar } from "./SidebarContext";

interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
}

export function Breadcrumb({ items }: BreadcrumbProps) {
  const { collapsed, toggle } = useSidebar();

  return (
    <nav className="flex items-center gap-3 text-sm text-subtle mb-6">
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
    </nav>
  );
}
