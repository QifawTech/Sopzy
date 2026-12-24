import { useState, useRef, useEffect } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  UtensilsCrossed,
  FolderOpen,
  ShoppingCart,
  ClipboardList,
  Store,
  Building2,
  CreditCard,
  Bike,
  LayoutGrid,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  LogOut,
  User,
  Users,
  Image as ImageIcon,
  ChefHat,
  X,
  FileText,
  FileSpreadsheet,
  MonitorPlay,
  Megaphone,
  Wallet,
  Gift,
} from "lucide-react";
import { toast } from "sonner";
import { storeApi } from "@/lib/api";
import { featureKeyForPath, readStoredFeatureFlags, storeFeatureFlags } from "@/lib/storeFeatures";
import type { StoreFeatureKey } from "@/lib/storeFeatures";
import { getRole } from "@/lib/permissions";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { AdSlot } from "@/components/ads/AdSlot";

interface MenuItemDef {
  label: string;
  path: string;
  icon: React.ReactNode;
}

interface MenuGroup {
  label: string;
  icon: React.ReactNode;
  children?: MenuItemDef[];
  path?: string;
}

const storeAdminMenu: MenuGroup[] = [
  { label: "Dashboard", icon: <LayoutDashboard size={18} />, path: "/store-admin/dashboard" },
  { label: "POS", icon: <ShoppingCart size={18} />, path: "/store-admin/create-order" },
  { label: "GST Reports", icon: <FileSpreadsheet size={18} />, path: "/store-admin/gst-reports" },
  { label: "Settlements", icon: <Wallet size={18} />, path: "/store-admin/settlements" },
  {
    label: "Catalog",
    icon: <UtensilsCrossed size={18} />,
    children: [
      { label: "Menu Items", path: "/store-admin/catalog/menu", icon: <UtensilsCrossed size={16} /> },
      { label: "Categories", path: "/store-admin/catalog/category", icon: <FolderOpen size={16} /> },
    ],
  },
  { label: "POS Orders", icon: <ClipboardList size={18} />, path: "/store-admin/orders" },
  { label: "Sopzy Orders", icon: <ClipboardList size={18} />, path: "/store-admin/sopzy-orders" },
  { label: "Banners", icon: <ImageIcon size={18} />, path: "/store-admin/banners" },
  { label: "Pages", icon: <FileText size={18} />, path: "/store-admin/pages" },
];

const theatreScreensMenuItem: MenuGroup = {
  label: "Screens",
  icon: <MonitorPlay size={18} />,
  path: "/store-admin/screens",
};

const hallMenu: MenuGroup[] = [
  { label: "Dashboard", icon: <LayoutDashboard size={18} />, path: "/store-admin/hall" },
  { label: "POS", icon: <ShoppingCart size={18} />, path: "/store-admin/hall/desk" },
  { label: "GST Reports", icon: <FileSpreadsheet size={18} />, path: "/store-admin/gst-reports" },
  { label: "Settlements", icon: <Wallet size={18} />, path: "/store-admin/settlements" },
  { label: "Orders", icon: <ClipboardList size={18} />, path: "/store-admin/hall/tokens" },
  { label: "Sopzy Orders", icon: <ClipboardList size={18} />, path: "/store-admin/hall/app-orders" },
  { label: "Counters", icon: <Store size={18} />, path: "/store-admin/hall/counters" },
];

const staffMenuItem: MenuGroup = {
  label: "Staff",
  icon: <Users size={18} />,
  path: "/store-admin/staff",
};

const counterOrdersItem: MenuGroup = {
  label: "Counter Orders",
  icon: <ClipboardList size={18} />,
  path: "/store-admin/counter-orders",
};

const counterAppOrdersItem: MenuGroup = {
  label: "Sopzy Orders",
  icon: <ClipboardList size={18} />,
  path: "/store-admin/counter-app-orders",
};

const counterKitchenItem: MenuGroup = {
  label: "Live Orders",
  icon: <ChefHat size={18} />,
  path: "/store-admin/live-tokens",
};

// Restaurant staff roles get a minimal, role-specific menu.
const captainMenu: MenuGroup[] = [
  { label: "Captain POS", icon: <ShoppingCart size={18} />, path: "/restaurant/pos" },
];

const kotMenu: MenuGroup[] = [
  { label: "Kitchen", icon: <ChefHat size={18} />, path: "/restaurant/kot" },
];

const superAdminMenu: MenuGroup[] = [
  { label: "Dashboard", icon: <LayoutDashboard size={18} />, path: "/admin/dashboard" },
  { label: "Stores", icon: <Store size={18} />, path: "/admin/stores" },
  { label: "Franchises", icon: <Building2 size={18} />, path: "/admin/franchises" },
  { label: "Customers", icon: <User size={18} />, path: "/admin/customers" },
  { label: "Plans", icon: <CreditCard size={18} />, path: "/admin/plans" },
  { label: "Banners", icon: <ImageIcon size={18} />, path: "/admin/banners" },
  { label: "Categories", icon: <LayoutGrid size={18} />, path: "/admin/categories" },
  { label: "Delivery Partners", icon: <Bike size={18} />, path: "/admin/delivery-partners" },
  { label: "Delivery Pay", icon: <CreditCard size={18} />, path: "/admin/delivery-pay" },
  { label: "Settlements", icon: <Wallet size={18} />, path: "/admin/settlements" },
  { label: "Referrals", icon: <Gift size={18} />, path: "/admin/referrals" },
  { label: "Ads", icon: <Megaphone size={18} />, path: "/admin/ads" },
];

const franchiseAdminMenu: MenuGroup[] = [
  { label: "Dashboard", icon: <LayoutDashboard size={18} />, path: "/franchise-admin/dashboard" },
  { label: "Stores", icon: <Store size={18} />, path: "/franchise-admin/stores" },
  { label: "Commissions", icon: <Wallet size={18} />, path: "/franchise-admin/commissions" },
];

interface SidebarProps {
  collapsed: boolean;
  onClose: () => void;
}

export function Sidebar({ collapsed, onClose }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ Catalog: true });
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const isStoreAdmin = localStorage.getItem("is_store_admin") === "true";
  const isSuperAdmin = localStorage.getItem("is_super_admin") === "true";
  const storeName = localStorage.getItem("store_name") || "My Store";
  const parsedUser = (() => {
    try {
      const raw = localStorage.getItem("user");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();
  const userEmail = parsedUser.email || "";
  const userName = parsedUser.username || "User";

  const role = getRole();
  const isFranchiseAdmin = role === "franchise_admin";
  const franchiseName = localStorage.getItem("franchise_name") || "Franchise Admin";
  const storeType = (() => {
    try {
      const raw = localStorage.getItem("store");
      return raw ? JSON.parse(raw)?.type : null;
    } catch {
      return null;
    }
  })();
  const isTheatre = storeType === "theatre";
  const isRestaurant = storeType === "restaurant";
  const isCafe = storeType === "cafe";
  const isTeaShop = storeType === "tea_shop";

  const storeId = localStorage.getItem("store_id") || "";
  const [planName, setPlanName] = useState("");
  const [allowCaptainPrint, setAllowCaptainPrint] = useState(() => {
    try {
      const raw = localStorage.getItem("store");
      return !!JSON.parse(raw || "{}")?.allow_captain_print;
    } catch {
      return false;
    }
  });
  const [posEnabled, setPosEnabled] = useState(() => {
    try {
      const raw = localStorage.getItem("store");
      return JSON.parse(raw || "{}")?.pos_enabled !== false;
    } catch {
      return true;
    }
  });
  const [featureFlags, setFeatureFlags] = useState<Record<StoreFeatureKey, boolean>>(() => readStoredFeatureFlags());
  const [storeLogo, setStoreLogo] = useState<string>(() => {
    try {
      const raw = localStorage.getItem("store");
      return JSON.parse(raw || "{}")?.logo || "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    if (!isStoreAdmin || !storeId) return;
    storeApi.getById(storeId)
      .then((s) => {
        setPosEnabled(s.pos_enabled !== false);
        setFeatureFlags(storeFeatureFlags(s));
        setStoreLogo(s.logo || "");
        try { localStorage.setItem("store", JSON.stringify(s)); } catch { /* ignore */ }
      })
      .catch(() => {});
  }, [isStoreAdmin, storeId]);

  useEffect(() => {
    if (!isStoreAdmin || !storeId) return;
    storeApi.getSubscription(storeId)
      .then((sub) => {
        if (sub.subscribed && sub.plan_slug) setPlanName(sub.plan_slug);
      })
      .catch(() => {});
  }, [isStoreAdmin, storeId]);

  useEffect(() => {
    if (isStoreAdmin || !storeId) return;
    storeApi.getById(storeId)
      .then((s) => {
        setAllowCaptainPrint(!!s.allow_captain_print);
        setPosEnabled(s.pos_enabled !== false);
        setFeatureFlags(storeFeatureFlags(s));
        setStoreLogo(s.logo || "");
        try { localStorage.setItem("store", JSON.stringify(s)); } catch { /* ignore */ }
      })
      .catch(() => {});
  }, [isStoreAdmin, storeId]);

  const subtitle = isStoreAdmin && planName ? `${planName.charAt(0).toUpperCase()}${planName.slice(1)} Plan` : userEmail;

  // Restaurant and cafe admins use the dine-in POS (table# + mobile) as their only POS, and
  // manage staff — the kitchen (KOT) board is for KOT users only.
  // Tea shops get Sopzy Orders too (app delivery), but no banners.
  // Their POS Orders shows as plain "Orders". Restaurant + cafe unchanged.
  const foodMenu: MenuGroup[] = (isRestaurant || isCafe)
    ? storeAdminMenu
    : storeAdminMenu
        .filter(
          (m) => m.path !== "/store-admin/banners" && (isTeaShop || m.path !== "/store-admin/sopzy-orders")
        )
        .map((m) =>
          m.path === "/store-admin/orders" ? { ...m, label: "Orders" } : m
        );
  const isFoodCourt = storeType === "food_court";
  // Counter inside a hall: cooks only. No POS billing menu.
  const isCounter = (() => {
    try {
      const raw = localStorage.getItem("store");
      const parsed = raw ? JSON.parse(raw) : null;
      return !!(parsed && typeof parsed === "object" && parsed.food_court_id);
    } catch {
      return false;
    }
  })();
  // Counters: Dashboard, Catalog, Live Orders, Counter Orders,
  // Sopzy Orders. No Staff for now. Banners stay.
  const counterMenu = (base: MenuGroup[]): MenuGroup[] => {
    const ordered: MenuGroup[] = [];
    for (const m of base) {
      if (m.path === "/store-admin/dashboard") {
        ordered.push(m);
      } else if (m.label === "Catalog") {
        ordered.push(m);
      }
    }
    ordered.push(counterKitchenItem, counterOrdersItem, counterAppOrdersItem);
    return ordered;
  };
  const noPos = (base: MenuGroup[]): MenuGroup[] =>
    isCounter ? counterMenu(base) : base;
  const storeMenu: MenuGroup[] = isFoodCourt
    ? hallMenu
    : isRestaurant || isCafe
      ? [
          ...noPos(foodMenu).map((m) =>
            m.path === "/store-admin/create-order" ? { ...m, path: "/restaurant/pos" } : m
          ),
          ...(isCounter ? [] : [staffMenuItem]),
        ]
      : isTeaShop
        ? noPos(foodMenu).map((m) =>
            m.path === "/store-admin/create-order" ? { ...m, path: "/restaurant/pos" } : m
          )
        : isTheatre
          ? [...noPos(foodMenu), theatreScreensMenuItem]
          : noPos(foodMenu);
  const appOnlyMenu = (base: MenuGroup[]): MenuGroup[] => {
    if (posEnabled) return base;
    return base
      .filter((m) => m.path !== "/store-admin/orders")
      .map((m) =>
        m.path === "/store-admin/create-order" || m.path === "/restaurant/pos"
          ? { ...m, label: "Running Orders", path: "/store-admin/create-order" }
          : m
      );
  };
  const isPathAllowed = (path?: string): boolean => {
    if (!path) return true;
    const key = featureKeyForPath(path);
    return key ? featureFlags[key] : true;
  };
  const filterFeatures = (base: MenuGroup[]): MenuGroup[] =>
    base
      .map((m) => ({ ...m, children: m.children?.filter((c) => isPathAllowed(c.path)) }))
      .filter((m) => isPathAllowed(m.path));
  const menuGroups: MenuGroup[] = isSuperAdmin
    ? superAdminMenu
    : isFranchiseAdmin
      ? franchiseAdminMenu
      : isStoreAdmin
        ? filterFeatures(appOnlyMenu(storeMenu))
        : role === "captain"
          ? posEnabled
            ? captainMenu
            : []
          : role === "kot"
            ? kotMenu
            : [];

  const isMobile = (): boolean => window.innerWidth < 1024;

  const handleLogout = (): void => {
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith("captain_cart_")) sessionStorage.removeItem(k);
    });
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("is_store_admin");
    localStorage.removeItem("is_super_admin");
    localStorage.removeItem("is_franchise_admin");
    localStorage.removeItem("franchise_id");
    localStorage.removeItem("franchise_name");
    localStorage.removeItem("store");
    localStorage.removeItem("store_id");
    localStorage.removeItem("store_name");
    localStorage.removeItem("user_id");
    localStorage.removeItem("user_role");
    localStorage.removeItem("user");
    toast.success(
      <div>
        <strong>Logged out successfully</strong>
        <div>You have been logged out securely</div>
      </div>
    );
    navigate("/login");
  };

  const handleNavClick = (): void => {
    if (isMobile()) onClose();
  };

  const toggleGroup = (label: string): void => {
    setExpanded((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  // Detail pages keep the parent lit (eye navigation).
  const DETAIL_PARENTS: [string, string][] = [
    ["/store-admin/orders/", "/store-admin/orders"],
    ["/store-admin/hall/orders/", "/store-admin/hall/tokens"],
    ["/store-admin/counter-orders/", "/store-admin/counter-orders"],
    ["/store-admin/hall/counter/", "/store-admin/hall/desk"],
    ["/admin/franchise/", "/admin/franchises"],
    ["/franchise-admin/stores/", "/franchise-admin/stores"],
  ];
  const isActive = (path: string): boolean => {
    if (location.pathname === path) return true;
    for (const [prefix, parent] of DETAIL_PARENTS) {
      if (parent === path && location.pathname.startsWith(prefix)) return true;
    }
    return false;
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <aside
      className={`h-dvh bg-navy text-white flex flex-col shrink-0 transition-all duration-300 ease-in-out overflow-hidden ${
        collapsed ? "w-0" : "w-60"
      }`}
    >
      <div className="w-60 h-full flex flex-col">
        <div className="px-3 py-4 bg-white border-b border-navy-light flex items-center justify-center">
          <div className="flex items-center">
            <BrandLogo variant="light" height={36} />
          </div>
          <button onClick={onClose} className="lg:hidden p-1 text-gray-400 hover:text-white">
            <X size={20} />
          </button>
        </div>

        <div className="px-3 pt-4 pb-2">
          <div className="text-[12px] font-medium text-gray-400 tracking-wider px-2 mb-2">
            {isSuperAdmin ? "Admin" : isFranchiseAdmin ? franchiseName : storeName}
          </div>
        </div>

        <nav className="flex-1 min-h-0 px-2 space-y-0.5 overflow-y-auto">
          {menuGroups.map((group) =>
            group.children ? (
              <div key={group.label}>
                <button
                  onClick={() => toggleGroup(group.label)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm text-gray-300 hover:bg-navy-light hover:text-white transition-colors"
                >
                  {group.icon}
                  <span className="flex-1 text-left">{group.label}</span>
                  {expanded[group.label] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {expanded[group.label] && (
                  <div className="ml-4 mt-0.5 space-y-0.5">
                    {group.children.map((child) => (
                      <NavLink
                        key={child.path}
                        to={child.path}
                        onClick={handleNavClick}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[13px] transition-colors ${
                          isActive(child.path)
                            ? "bg-navy-light text-white"
                            : "text-gray-400 hover:bg-navy-light hover:text-white"
                        }`}
                      >
                        {child.icon}
                        {child.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <NavLink
                key={group.label}
                to={group.path!}
                onClick={handleNavClick}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors ${
                  isActive(group.path!)
                    ? "bg-navy-light text-white"
                    : "text-gray-300 hover:bg-navy-light hover:text-white"
                }`}
              >
                {group.icon}
                {group.label}
              </NavLink>
            )
          )}
        </nav>

        <AdSlot slot="sidebar" variant="sidebar" className="mx-2 mb-2 max-h-[394px]" />

        <div className="px-2 py-3 border-t border-navy-light relative" ref={userMenuRef}>
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-md hover:bg-navy-light transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center text-black text-sm font-medium shrink-0 overflow-hidden">
              {storeLogo ? (
                <img src={storeLogo} alt={storeName} className="w-full h-full object-cover" />
              ) : (
                userName.charAt(0).toUpperCase()
              )}
            </div>
            <div className="flex-1 text-left min-w-0">
              <p className="text-sm font-medium text-white truncate">{userName}</p>
              <p className="text-xs text-gray-400 truncate">{subtitle}</p>
            </div>
            <ChevronUp size={16} className={`text-gray-400 transition-transform ${showUserMenu ? "" : "rotate-180"}`} />
          </button>

          {showUserMenu && (
            <div className="absolute left-2 right-2 bottom-full mb-2 bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="text-sm font-medium text-gray-900 truncate">{userName}</p>
                <p className="text-xs text-gray-500 truncate">{subtitle}</p>
              </div>
              <div className="py-1">
                {isStoreAdmin && (
                  <button
                    onClick={() => { setShowUserMenu(false); navigate("/store-admin/account"); handleNavClick(); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <User size={16} className="text-gray-500" />
                    Account
                  </button>
                )}
                {!isStoreAdmin && role === "captain" && allowCaptainPrint && (
                  <button
                    onClick={() => { setShowUserMenu(false); navigate("/restaurant/printer-settings"); handleNavClick(); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <User size={16} className="text-gray-500" />
                    Printer Settings
                  </button>
                )}
                <button
                  onClick={() => { setShowUserMenu(false); handleNavClick(); handleLogout(); }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <LogOut size={16} className="text-gray-500" />
                  Log out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
