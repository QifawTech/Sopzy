import type { UserRole } from "@/types";

// UI-gating only — the backend is authoritative for every action. "*" = all permissions.
export const ROLE_PERMISSIONS: Record<UserRole, readonly string[]> = {
  super_admin: ["*"],
  store_admin: ["*"],
  franchise_admin: ["franchise.view"],
  captain: ["pos.create_order", "order.view_status"],
  kot: ["order.accept", "order.reject", "order.prepare", "order.ready"],
};

const ROLES: readonly UserRole[] = ["super_admin", "store_admin", "franchise_admin", "captain", "kot"];

export function getRole(): UserRole | null {
  const stored = localStorage.getItem("user_role");
  return ROLES.includes(stored as UserRole) ? (stored as UserRole) : null;
}

export function can(permission: string): boolean {
  const role = getRole();
  if (!role) return false;
  const perms = ROLE_PERMISSIONS[role];
  return perms.includes("*") || perms.includes(permission);
}

// Post-login landing per role. captain/KOT screens are Phase 2.
export function roleHome(role: UserRole | null): string {
  switch (role) {
    case "super_admin":
      return "/admin/dashboard";
    case "store_admin":
      return "/store-admin/dashboard";
    case "franchise_admin":
      return "/franchise-admin/dashboard";
    case "captain":
      return "/restaurant/pos";
    case "kot":
      return "/restaurant/kot";
    default:
      return "/";
  }
}
