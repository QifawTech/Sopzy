import { Menu } from "lucide-react";
import { useSidebar } from "./SidebarContext";

export function Topbar() {
  const { toggle } = useSidebar();

  return (
    <header className="h-14 bg-white border-b border-card-border flex items-center px-4 shrink-0">
      <button
        onClick={toggle}
        className="p-2 rounded-md hover:bg-muted-bg transition-colors text-subtle"
      >
        <Menu size={20} />
      </button>
    </header>
  );
}
