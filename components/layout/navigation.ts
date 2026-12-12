import type { Permission } from "@/lib/permissions";

export type NavIconKey =
  | "dashboard"
  | "properties"
  | "homeowners"
  | "residents"
  | "registrations"
  | "guests"
  | "scanner"
  | "logbook"
  | "locations"
  | "reports"
  | "settings"
  | "checkin"
  | "profile";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  requiredPermission?: Permission;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
  {
    label: "Properties",
    href: "/properties",
    icon: "properties",
    requiredPermission: "properties:manage",
  },
  {
    label: "Homeowners",
    href: "/homeowners",
    icon: "homeowners",
    requiredPermission: "homeowners:manage",
  },
  {
    label: "Residents",
    href: "/residents",
    icon: "residents",
    requiredPermission: "residents:read_basic",
  },
  {
    label: "Registrations",
    href: "/registrations",
    icon: "registrations",
    requiredPermission: "registrations:manage",
  },
  {
    label: "Guests",
    href: "/guests",
    icon: "guests",
    requiredPermission: "guests:manage",
  },
  {
    label: "QR Scanner",
    href: "/scanner",
    icon: "scanner",
    requiredPermission: "scanner:operate",
  },
  {
    label: "Logbook",
    href: "/logbook",
    icon: "logbook",
    requiredPermission: "logbook:read",
  },
  {
    label: "Locations",
    href: "/locations",
    icon: "locations",
    requiredPermission: "locations:manage",
  },
  {
    label: "Reports",
    href: "/reports",
    icon: "reports",
    requiredPermission: "reports:view",
  },
  {
    label: "Settings",
    href: "/settings",
    icon: "settings",
    requiredPermission: "settings:manage",
  },
];

export const HOMEOWNER_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/homeowner/dashboard", icon: "dashboard" },
  { label: "Check In / Out", href: "/homeowner/check-in", icon: "checkin" },
  { label: "My Residents", href: "/homeowner/residents", icon: "residents" },
  { label: "My Guests", href: "/homeowner/guests", icon: "guests" },
  { label: "My Logbook", href: "/homeowner/logbook", icon: "logbook" },
  { label: "My Profile", href: "/homeowner/profile", icon: "profile" },
  { label: "Settings", href: "/homeowner/settings", icon: "settings" },
];

export function getPageTitleForPath(pathname: string): string {
  const all = [...HOMEOWNER_NAV_ITEMS, ...SIDEBAR_NAV_ITEMS];
  const match = all.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  return match?.label ?? "Dashboard";
}
