import type { Permission } from "@/lib/permissions";
import type { UserRole } from "@/types";

export type NavIconKey =
  | "dashboard"
  | "properties"
  | "registrations"
  | "logbook"
  | "reports"
  | "settings"
  | "checkin"
  | "residents";

export interface NavItem {
  label: string;
  mobileLabel: string;
  href: string;
  icon: NavIconKey;
  group: string;
  requiredPermission?: Permission;
}

// Admin: 6 clean modules (includes Register Properties for building/unit setup)
export const ADMIN_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    mobileLabel: "Home",
    href: "/dashboard",
    icon: "dashboard",
    group: "Menu",
  },
  {
    label: "Building & Units",
    mobileLabel: "Units",
    href: "/properties",
    icon: "properties",
    group: "Menu",
    requiredPermission: "properties:manage",
  },
  {
    label: "Accounts",
    mobileLabel: "Accounts",
    href: "/accounts",
    icon: "registrations",
    group: "Menu",
    requiredPermission: "registrations:manage",
  },
  {
    label: "Currently Inside",
    mobileLabel: "Inside",
    href: "/currently-inside",
    icon: "residents",
    group: "Menu",
    requiredPermission: "occupancy:read",
  },
  {
    label: "Logbook",
    mobileLabel: "Logbook",
    href: "/logbook",
    icon: "logbook",
    group: "Menu",
    requiredPermission: "logbook:read",
  },
  {
    label: "Reports",
    mobileLabel: "Reports",
    href: "/reports",
    icon: "reports",
    group: "Menu",
    requiredPermission: "reports:view",
  },
  {
    label: "Settings",
    mobileLabel: "Settings",
    href: "/settings",
    icon: "settings",
    group: "Menu",
    requiredPermission: "settings:manage",
  },
];

// Guard (staff): 2 clean modules only
export const GUARD_NAV_ITEMS: NavItem[] = [
  {
    label: "Check In / Out",
    mobileLabel: "Check In",
    href: "/check-in",
    icon: "checkin",
    group: "Guard Station",
    requiredPermission: "checkin:guard_assist",
  },
  {
    label: "Currently Inside",
    mobileLabel: "Inside",
    href: "/currently-inside",
    icon: "residents",
    group: "Guard Station",
    requiredPermission: "occupancy:read",
  },
  {
    label: "Logbook",
    mobileLabel: "Logbook",
    href: "/logbook",
    icon: "logbook",
    group: "Guard Station",
    requiredPermission: "logbook:read",
  },
];

// Homeowner: 3 clean modules
export const HOMEOWNER_NAV_ITEMS: NavItem[] = [
  {
    label: "Check In / Out",
    mobileLabel: "Check In",
    href: "/homeowner/dashboard",
    icon: "checkin",
    group: "Homeowner",
  },
  {
    label: "My Household",
    mobileLabel: "Household",
    href: "/homeowner/residents",
    icon: "residents",
    group: "Homeowner",
  },
  {
    label: "My Logbook",
    mobileLabel: "Logbook",
    href: "/homeowner/logbook",
    icon: "logbook",
    group: "Homeowner",
  },
];

export function getNavItemsForRole(role: UserRole): NavItem[] {
  if (role === "homeowner") return HOMEOWNER_NAV_ITEMS;
  if (role === "staff") return GUARD_NAV_ITEMS;
  return ADMIN_NAV_ITEMS;
}

export function getPageTitleForPath(pathname: string): string {
  if (pathname.startsWith("/homeowner/setup")) return "Account Setup";
  const all = [...HOMEOWNER_NAV_ITEMS, ...GUARD_NAV_ITEMS, ...ADMIN_NAV_ITEMS];
  const match = all.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  return match?.label ?? "Dashboard";
}
