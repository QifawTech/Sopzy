import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import type { ReactNode } from "react";
import { appUrl, isAppDomain } from "@/lib/domain";
import { getRole } from "@/lib/permissions";
import type { UserRole } from "@/types";

interface ProtectedRouteProps {
  children: ReactNode;
  // Legacy single-role prop (still used by existing route groups).
  requiredRole?: "store_admin" | "super_admin";
  // New multi-role gate. super_admin is always allowed (superset) unless disabled.
  allowedRoles?: UserRole[];
  allowSuperAdmin?: boolean;
}

function ExternalRedirect({ url }: { url: string }) {
  useEffect(() => {
    window.location.href = url;
  }, [url]);
  return null;
}

export function ProtectedRoute({ children, requiredRole, allowedRoles, allowSuperAdmin = true }: ProtectedRouteProps) {
  const token = localStorage.getItem("access_token");

  if (!token) {
    if (!isAppDomain()) {
      return <ExternalRedirect url={appUrl("/login")} />;
    }
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles) {
    const role = getRole();
    const permitted = (allowSuperAdmin && role === "super_admin") || (role !== null && allowedRoles.includes(role));
    if (!permitted) {
      return <Navigate to="/404" replace />;
    }
    return <>{children}</>;
  }

  if (requiredRole === "store_admin" && localStorage.getItem("is_store_admin") !== "true") {
    return <Navigate to="/404" replace />;
  }

  if (requiredRole === "super_admin" && localStorage.getItem("is_super_admin") !== "true") {
    return <Navigate to="/404" replace />;
  }

  return <>{children}</>;
}
