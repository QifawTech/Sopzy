import { useEffect } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import type { RouteObject } from "react-router-dom";
import { Toaster } from "sonner";
import { isRootDomain, isAppDomain, appUrl } from "@/lib/domain";

function RedirectToApp({ path }: { path: string }) {
  useEffect(() => {
    window.location.href = appUrl(path);
  }, [path]);
  return null;
}

const landingRoutes: RouteObject[] = [
  {
    path: "/",
    lazy: () => import("@/pages/LandingPage").then((m) => ({ Component: m.default })),
  },
  {
    path: "/shop/:store_id",
    lazy: () => import("@/pages/ShopPage").then((m) => ({ Component: m.default })),
  },
  {
    path: "/hall/:hall_id",
    lazy: () => import("@/pages/HallOrderPage").then((m) => ({ Component: m.default })),
  },
  {
    path: "/rider/join",
    lazy: () => import("@/pages/RiderJoinPage").then((m) => ({ Component: m.default })),
  },
  {
    path: "/tsp-return",
    lazy: () => import("@/pages/TspReturnPage").then((m) => ({ Component: m.default })),
  },
  {
    path: "/shop/:store_id/page/:slug",
    lazy: () => import("@/pages/StorePagePage").then((m) => ({ Component: m.default })),
  },
  {
    lazy: () => import("@/components/landing/LegalLayout").then((m) => ({ Component: m.LegalLayout })),
    children: [
      {
        path: "/privacy-policy",
        lazy: () => import("@/pages/legal/PrivacyPolicyPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/terms-of-use",
        lazy: () => import("@/pages/legal/TermsOfUsePage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/refund-policy",
        lazy: () => import("@/pages/legal/RefundPolicyPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/return-policy",
        lazy: () => import("@/pages/legal/ReturnPolicyPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/digital-products-policy",
        lazy: () => import("@/pages/legal/DigitalProductsPolicyPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/custom-orders-policy",
        lazy: () => import("@/pages/legal/CustomOrdersPolicyPage").then((m) => ({ Component: m.default })),
      },
    ],
  },
];

const appOnlyRoutes: RouteObject[] = [
  {
    path: "/",
    Component: () => <Navigate to="/login" replace />,
  },
];

const appRoutes: RouteObject[] = [
  {
    path: "/login",
    lazy: () => import("@/pages/LoginPage").then((m) => ({ Component: m.default })),
  },
  {
    path: "/auth/access",
    lazy: () => import("@/pages/AccessDeniedPage").then((m) => ({ Component: m.default })),
  },
  {
    path: "/create-store",
    lazy: () => import("@/pages/CreateStorePage").then((m) => ({ Component: m.default })),
  },
  {
    lazy: async () => {
      const [{ ProtectedRoute }, { AdminLayout }] = await Promise.all([
        import("@/components/ProtectedRoute"),
        import("@/components/layout/AdminLayout"),
      ]);
      return {
        Component: () => (
          <ProtectedRoute requiredRole="store_admin">
            <AdminLayout />
          </ProtectedRoute>
        ),
      };
    },
    children: [
      {
        path: "/store-admin/dashboard",
        lazy: () => import("@/pages/store-admin/DashboardPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/settlements",
        lazy: () => import("@/pages/store-admin/SettlementsPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/gst-reports",
        lazy: () => import("@/pages/store-admin/GstReportsPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/catalog/menu",
        lazy: () => import("@/pages/store-admin/MenuPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/catalog/add-item",
        lazy: () => import("@/pages/store-admin/AddItemPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/catalog/category",
        lazy: () => import("@/pages/store-admin/CategoriesPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/catalog/add-category",
        lazy: () => import("@/pages/store-admin/AddCategoryPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/orders",
        lazy: () => import("@/pages/store-admin/OrdersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/sopzy-orders",
        lazy: () => import("@/pages/store-admin/SopzyOrdersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/orders/:id",
        lazy: () => import("@/pages/store-admin/OrderDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/hall",
        lazy: () => import("@/pages/store-admin/foodcourt/HallDashboardPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/hall/desk",
        lazy: () => import("@/pages/store-admin/foodcourt/BillDeskPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/hall/tokens",
        lazy: () => import("@/pages/store-admin/foodcourt/TokensPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/hall/app-orders",
        lazy: () => import("@/pages/store-admin/foodcourt/HallAppOrdersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/hall/counters",
        lazy: () => import("@/pages/store-admin/foodcourt/CountersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/hall/counter/:id",
        lazy: () => import("@/pages/store-admin/foodcourt/CounterMenuPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/hall/orders/:id",
        lazy: () => import("@/pages/store-admin/foodcourt/HallBillDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/counter-orders/:id",
        lazy: () => import("@/pages/store-admin/foodcourt/HallBillDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/counter-orders",
        lazy: () => import("@/pages/store-admin/foodcourt/CounterInboxPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/counter-app-orders",
        lazy: () => import("@/pages/store-admin/foodcourt/CounterAppOrdersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/counter-app-orders/:id",
        lazy: () => import("@/pages/store-admin/foodcourt/CounterAppOrderDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/live-tokens",
        lazy: () => import("@/pages/store-admin/foodcourt/CounterKitchenPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/banners",
        lazy: () => import("@/pages/store-admin/BannersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/create-order",
        lazy: () => import("@/pages/store-admin/CreateOrderPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/account",
        lazy: () => import("@/pages/store-admin/AccountPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/pages",
        lazy: () => import("@/pages/store-admin/PagesPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/pages/new",
        lazy: () => import("@/pages/store-admin/PageEditorPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/pages/:id/edit",
        lazy: () => import("@/pages/store-admin/PageEditorPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/screens",
        lazy: () => import("@/pages/store-admin/ScreensPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/store-admin/staff",
        lazy: () => import("@/pages/store-admin/StaffPage").then((m) => ({ Component: m.default })),
      },
    ],
  },
  {
    lazy: async () => {
      const [{ ProtectedRoute }, { AdminLayout }] = await Promise.all([
        import("@/components/ProtectedRoute"),
        import("@/components/layout/AdminLayout"),
      ]);
      return {
        Component: () => (
          <ProtectedRoute allowedRoles={["store_admin", "captain"]}>
            <AdminLayout />
          </ProtectedRoute>
        ),
      };
    },
    children: [
      {
        path: "/restaurant/pos",
        lazy: () => import("@/pages/restaurant/CaptainPosPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/restaurant/printer-settings",
        lazy: () => import("@/pages/restaurant/PrinterSettingsPage").then((m) => ({ Component: m.default })),
      },
    ],
  },
  {
    lazy: async () => {
      const [{ ProtectedRoute }, { AdminLayout }] = await Promise.all([
        import("@/components/ProtectedRoute"),
        import("@/components/layout/AdminLayout"),
      ]);
      return {
        Component: () => (
          <ProtectedRoute allowedRoles={["kot"]}>
            <AdminLayout />
          </ProtectedRoute>
        ),
      };
    },
    children: [
      {
        path: "/restaurant/kot",
        lazy: () => import("@/pages/restaurant/KotQueuePage").then((m) => ({ Component: m.default })),
      },
    ],
  },
  {
    lazy: async () => {
      const [{ ProtectedRoute }, { AdminLayout }] = await Promise.all([
        import("@/components/ProtectedRoute"),
        import("@/components/layout/AdminLayout"),
      ]);
      return {
        Component: () => (
          <ProtectedRoute allowedRoles={["franchise_admin"]} allowSuperAdmin={false}>
            <AdminLayout />
          </ProtectedRoute>
        ),
      };
    },
    children: [
      {
        path: "/franchise-admin/dashboard",
        lazy: () => import("@/pages/franchise-admin/FranchiseDashboardPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/franchise-admin/stores",
        lazy: () => import("@/pages/franchise-admin/StoresPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/franchise-admin/stores/:storeId",
        lazy: () => import("@/pages/franchise-admin/FranchiseStoreLayout").then((m) => ({ Component: m.default })),
        children: [
          {
            index: true,
            lazy: () => import("@/pages/franchise-admin/DashboardPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "catalog",
            lazy: () => import("@/pages/franchise-admin/CatalogPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "orders",
            lazy: () => import("@/pages/franchise-admin/OrdersPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "orders/:orderId",
            lazy: () => import("@/pages/franchise-admin/OrderDetailPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "sopzy-orders",
            lazy: () => import("@/pages/franchise-admin/SopzyOrdersPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "sopzy-orders/:orderId",
            lazy: () => import("@/pages/franchise-admin/OrderDetailPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "gst-reports",
            lazy: () => import("@/pages/franchise-admin/GstReportsPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "settlements",
            lazy: () => import("@/pages/franchise-admin/SettlementsPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "pages",
            lazy: () => import("@/pages/franchise-admin/PagesPage").then((m) => ({ Component: m.default })),
          },
          {
            path: "staff",
            lazy: () => import("@/pages/franchise-admin/StaffPage").then((m) => ({ Component: m.default })),
          },
        ],
      },
      {
        path: "/franchise-admin/commissions",
        lazy: () => import("@/pages/franchise-admin/CommissionsPage").then((m) => ({ Component: m.default })),
      },
    ],
  },
  {
    lazy: async () => {
      const [{ ProtectedRoute }, { AdminLayout }] = await Promise.all([
        import("@/components/ProtectedRoute"),
        import("@/components/layout/AdminLayout"),
      ]);
      return {
        Component: () => (
          <ProtectedRoute requiredRole="super_admin">
            <AdminLayout />
          </ProtectedRoute>
        ),
      };
    },
    children: [
      {
        path: "/admin/dashboard",
        lazy: () => import("@/pages/super-admin/DashboardPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/stores",
        lazy: () => import("@/pages/super-admin/StoresPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/franchises",
        lazy: () => import("@/pages/super-admin/FranchisesPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/franchise/create",
        lazy: () => import("@/pages/super-admin/CreateFranchisePage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/franchise/:id",
        lazy: () => import("@/pages/super-admin/FranchiseDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/franchise-commissions",
        lazy: () => import("@/pages/super-admin/FranchiseCommissionsPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/store/create",
        lazy: () => import("@/pages/super-admin/CreateStorePage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/store/:id",
        lazy: () => import("@/pages/super-admin/ViewStorePage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/plans",
        lazy: () => import("@/pages/super-admin/PlansPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/banners",
        lazy: () => import("@/pages/super-admin/BannersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/ads",
        lazy: () => import("@/pages/super-admin/AdsPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/categories",
        lazy: () => import("@/pages/super-admin/GlobalCategoriesPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/delivery-partners",
        lazy: () => import("@/pages/super-admin/DeliveryPartnersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/delivery-partners/:partnerId",
        lazy: () => import("@/pages/super-admin/DeliveryPartnerDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/customers",
        lazy: () => import("@/pages/super-admin/CustomersPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/customers/:customerId",
        lazy: () => import("@/pages/super-admin/CustomerDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/orders/:orderId",
        lazy: () => import("@/pages/super-admin/AdminOrderDetailPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/delivery-pay",
        lazy: () => import("@/pages/super-admin/DeliveryPayPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/settlements",
        lazy: () => import("@/pages/super-admin/SettlementsPage").then((m) => ({ Component: m.default })),
      },
      {
        path: "/admin/referrals",
        lazy: () => import("@/pages/super-admin/ReferralsPage").then((m) => ({ Component: m.default })),
      },
    ],
  },
];

const catchAll: RouteObject = {
  path: "*",
  lazy: () => import("@/pages/NotFoundPage").then((m) => ({ Component: m.default })),
};

function buildRoutes(): RouteObject[] {
  const isRoot = isRootDomain();
  const isApp = isAppDomain();

  // Localhost: both are true — serve everything
  if (isRoot && isApp) {
    return [
      {
        path: "/",
        lazy: () => import("@/pages/LandingPage").then((m) => ({ Component: m.default })),
      },
      ...landingRoutes.filter((r) => r.path !== "/"),
      ...appRoutes,
      catchAll,
    ];
  }

  // Root domain (sopzy.in / www.sopzy.in): landing + shop + redirect app routes
  if (isRoot) {
    return [
      ...landingRoutes,
      {
        path: "/login",
        Component: () => <RedirectToApp path="/login" />,
      },
      {
        path: "/create-store",
        Component: () => <RedirectToApp path={`/create-store${window.location.search}`} />,
      },
      catchAll,
    ];
  }

  // App domain (app.sopzy.in): all app routes
  if (isApp) {
    return [...appOnlyRoutes, ...appRoutes, catchAll];
  }

  // Fallback: serve everything
  return [
    {
      path: "/",
      lazy: () => import("@/pages/LandingPage").then((m) => ({ Component: m.default })),
    },
    ...landingRoutes.filter((r) => r.path !== "/"),
    ...appRoutes,
    catchAll,
  ];
}

const router = createBrowserRouter(buildRoutes());

export default function App() {
  return (
    <>
      <Toaster position="top-right" richColors closeButton />
      <RouterProvider router={router} />
    </>
  );
}
