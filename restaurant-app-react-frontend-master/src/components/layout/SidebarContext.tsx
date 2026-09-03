import { createContext, useContext } from "react";

interface SidebarContextType {
  collapsed: boolean;
  toggle: () => void;
}

export const SidebarContext = createContext<SidebarContextType | null>(null);

export function useSidebar(): SidebarContextType {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within SidebarProvider");
  }
  return context;
}
