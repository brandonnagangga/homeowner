import type { Permission } from "@/lib/permissions";

export type NavIconKey =
  | "dashboard"
  | "properties"
  | "homeowners"
  | "residents"
  | "registrations"
  | "guests"
  | "logbook"
  | "locations"
  | "reports"
  | "settings"
  | "checkin"
  | "profile";

export interface NavItem {
  label: string;
  mobileLabel: string;
  href: string;
  icon: NavIconKey;
  group: string;
  mobilePrimary?: boolean;
  requiredPermission?: Permission;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    mobileLabel: "Home",
    href: "/dashboard",
    icon: "dashboard",
    group: "Overview",
    mobilePrimary: true,
  },
  {
    label: "Check In / Out",
    mobileLabel: "Check In",
    href: "/check-in",
    icon: "checkin",
    group: "Overview",
    mobilePrimary: true,
    requiredPermission: "checkin:guard_assist",
  },
  {
    label: "Properties",
    mobileLabel: "Units",
    href: "/properties",
    icon: "properties",
    group: "Directory",
    requiredPermission: "properties:manage",
  },
  {
    label: "Homeowners",
    mobileLabel: "Owners",
    href: "/homeowners",
    icon: "homeowners",
    group: "Directory",
    requiredPermission: "homeowners:manage",
  },
  {
    label: "Residents",
    mobileLabel: "Residents",
    href: "/residents",
    icon: "residents",
    group: "Directory",
    mobilePrimary: true,
    requiredPermission: "residents:read_basic",
  },
  {
    label: "Registrations",
    mobileLabel: "Invites",
    href: "/registrations",
    icon: "registrations",
    group: "Directory",
    requiredPermission: "registrations:manage",
  },
  {
    label: "Guests",
    mobileLabel: "Guests",
    href: "/guests",
    icon: "guests",
    group: "Directory",
    mobilePrimary: true,
    requiredPermission: "guests:manage",
  },
  {
    label: "Logbook",
    mobileLabel: "Logs",
    href: "/logbook",
    icon: "logbook",
    group: "Operations",
    mobilePrimary: true,
    requiredPermission: "logbook:read",
  },
  {
    label: "Locations",
    mobileLabel: "Locations",
    href: "/locations",
    icon: "locations",
    group: "Operations",
    requiredPermission: "locations:manage",
  },
  {
    label: "Reports",
    mobileLabel: "Reports",
    href: "/reports",
    icon: "reports",
    group: "Operations",
    requiredPermission: "reports:view",
  },
  {
    label: "Settings",
    mobileLabel: "Settings",
    href: "/settings",
    icon: "settings",
    group: "Operations",
    requiredPermission: "settings:manage",
  },
];

export const HOMEOWNER_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    mobileLabel: "Home",
    href: "/homeowner/dashboard",
    icon: "dashboard",
    group: "Portal",
    mobilePrimary: true,
  },
  {
    label: "Check In / Out",
    mobileLabel: "Check In",
    href: "/homeowner/check-in",
    icon: "checkin",
    group: "Portal",
    mobilePrimary: true,
  },
  {
    label: "My Residents",
    mobileLabel: "Residents",
    href: "/homeowner/residents",
    icon: "residents",
    group: "Household",
    mobilePrimary: true,
  },
  {
    label: "My Guests",
    mobileLabel: "Guests",
    href: "/homeowner/guests",
    icon: "guests",
    group: "Household",
    mobilePrimary: true,
  },
  {
    label: "My Logbook",
    mobileLabel: "Logs",
    href: "/homeowner/logbook",
    icon: "logbook",
    group: "Records",
    mobilePrimary: true,
  },
  {
    label: "My Profile",
    mobileLabel: "Profile",
    href: "/homeowner/profile",
    icon: "profile",
    group: "Records",
  },
  {
    label: "Settings",
    mobileLabel: "Settings",
    href: "/homeowner/settings",
    icon: "settings",
    group: "Records",
  },
];

export function getPageTitleForPath(pathname: string): string {
  const all = [...HOMEOWNER_NAV_ITEMS, ...SIDEBAR_NAV_ITEMS];
  const match = all.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  return match?.label ?? "Dashboard";
}
