"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  QrCode,
  ScanLine,
  Settings,
  UserCheck,
  UserCircle2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PwaInstallButton } from "@/components/pwa/pwa-install-button";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { StaffRole } from "@/types";
import {
  getPageTitleForPath,
  HOMEOWNER_NAV_ITEMS,
  SIDEBAR_NAV_ITEMS,
  type NavIconKey,
} from "./navigation";

const ICON_MAP: Record<NavIconKey, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  properties: Building2,
  homeowners: Home,
  residents: Users,
  registrations: UserPlus,
  guests: UserCheck,
  scanner: QrCode,
  logbook: BookOpen,
  locations: MapPin,
  reports: BarChart3,
  settings: Settings,
  checkin: ScanLine,
  profile: UserCircle2,
};

export interface AppShellProps {
  userName: string;
  userEmail: string;
  userRole: StaffRole;
  isPreviewMode: boolean;
  children: React.ReactNode;
}

export function AppShell({
  userName,
  userEmail,
  userRole,
  isPreviewMode,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = React.useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [pendingNav, setPendingNav] = React.useState<{
    targetHref: string;
    fromPath: string;
  } | null>(null);

  const pendingHref =
    pendingNav && pendingNav.fromPath === pathname
      ? pendingNav.targetHref
      : null;

  const visibleNavItems = React.useMemo(() => {
    if (userRole === "homeowner") {
      return HOMEOWNER_NAV_ITEMS;
    }
    return SIDEBAR_NAV_ITEMS.filter(
      (item) =>
        !item.requiredPermission ||
        hasPermission(userRole, item.requiredPermission),
    );
  }, [userRole]);

  async function handleSwitchPreviewRole(targetRole: "admin" | "homeowner") {
    await fetch("/api/auth/preview-role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: targetRole }),
    });
    router.push(
      targetRole === "homeowner" ? "/homeowner/dashboard" : "/dashboard",
    );
    router.refresh();
  }

  const pageTitle = getPageTitleForPath(pathname);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F8F6] text-[#1F2937]">
      {/* Mobile overlay */}
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* White Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#E5E7EB] bg-white transition-all duration-200",
          desktopCollapsed ? "lg:w-20" : "lg:w-64",
          sidebarOpen ? "w-64 translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
        aria-label="Primary navigation"
      >
        {/* Brand header */}
        <div className="flex h-16 items-center justify-between border-b border-[#E5E7EB] px-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-3 overflow-hidden"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#15803D] text-white">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            {!desktopCollapsed ? (
              <div className="leading-tight">
                <span className="block text-sm font-semibold text-[#1F2937]">
                  Resident
                </span>
                <span className="block text-xs font-medium text-[#15803D]">
                  Portal
                </span>
              </div>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F5F8F6] hover:text-[#1F2937] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNavItems.map((item) => {
            const Icon = ICON_MAP[item.icon];
            const effectivePath = pendingHref ?? pathname;
            const isActive =
              effectivePath === item.href ||
              effectivePath.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (pathname !== item.href) {
                    setPendingNav({ targetHref: item.href, fromPath: pathname });
                  }
                  setSidebarOpen(false);
                }}
                title={desktopCollapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  isActive
                    ? "bg-[#DCFCE7] font-medium text-[#15803D]"
                    : "text-[#475569] hover:bg-[#F5F8F6] hover:text-[#1F2937]",
                  desktopCollapsed && "lg:justify-center lg:px-2",
                )}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    isActive ? "text-[#15803D]" : "text-[#64748B]",
                  )}
                  aria-hidden="true"
                />
                {!desktopCollapsed ? <span>{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar role footer */}
        <div className="border-t border-[#E5E7EB] p-3">
          {!desktopCollapsed ? (
            <div className="rounded-lg bg-[#F5F8F6] px-3 py-2">
              <p className="truncate text-xs font-medium text-[#1F2937]">
                {userName}
              </p>
              <p className="text-xs capitalize text-[#64748B]">{userRole} Account</p>
            </div>
          ) : (
            <div className="flex justify-center">
              <UserCircle2 className="h-6 w-6 text-[#15803D]" aria-hidden="true" />
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div
        className={cn(
          "flex min-h-screen flex-col transition-all duration-200",
          desktopCollapsed ? "lg:pl-20" : "lg:pl-64",
        )}
      >
        {pendingHref ? (
          <div
            className="fixed inset-x-0 top-0 z-50 h-0.5 bg-[#DCFCE7]"
            aria-hidden="true"
          >
            <div className="h-full w-1/2 animate-pulse bg-[#15803D]" />
          </div>
        ) : null}
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#E5E7EB] p-2 text-[#1F2937] hover:bg-[#F5F8F6] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setDesktopCollapsed((prev) => !prev)}
              className="hidden rounded-lg border border-[#E5E7EB] p-2 text-[#1F2937] hover:bg-[#F5F8F6] lg:inline-flex"
              aria-label="Toggle sidebar width"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div>
              <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                <span>Resident Portal</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-[#15803D]">{pageTitle}</span>
              </div>
              <h1 className="text-lg font-semibold leading-tight text-[#1F2937] sm:text-xl">
                {pageTitle}
              </h1>
            </div>
          </div>

          {/* PWA Install + User Profile Menu */}
          <div className="flex items-center gap-2">
            <PwaInstallButton />
            <div className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm text-[#1F2937] hover:bg-[#F5F8F6]"
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
            >
              <UserCircle2
                className="h-5 w-5 text-[#15803D]"
                aria-hidden="true"
              />
              <span className="hidden max-w-[160px] truncate font-medium sm:inline">
                {userName}
              </span>
              <ChevronDown className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
            </button>

            {profileMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-xl border border-[#E5E7EB] bg-white p-2 shadow-md"
              >
                <div className="border-b border-[#E5E7EB] px-3 py-2">
                  <p className="truncate text-sm font-medium text-[#1F2937]">
                    {userName}
                  </p>
                  <p className="truncate text-xs text-[#64748B]">{userEmail}</p>
                  <Badge variant="success" className="mt-1.5 capitalize">
                    {userRole}
                  </Badge>
                </div>

                <div className="mt-1 space-y-1">
                  {hasPermission(userRole, "settings:manage") ? (
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#1F2937] hover:bg-[#F5F8F6]"
                    >
                      <Settings className="h-4 w-4 text-[#64748B]" />
                      <span>Account Settings</span>
                    </Link>
                  ) : null}

                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#DC2626] hover:bg-[#FEE2E2]/50 disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
                  </button>
                </div>
              </div>
            ) : null}
            </div>
          </div>
        </header>

        {/* Local Setup Preview Notice */}
        {isPreviewMode ? (
          <div className="border-b border-[#FDE68A] bg-[#FEF3C7]/70 px-4 py-2.5 text-xs text-[#92400E] sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Local setup preview is active because Supabase credentials are
                  not configured in <code>.env.local</code>. Add your Supabase
                  URL and keys to enable live database storage and login
                  enforcement.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={userRole === "admin" ? "default" : "secondary"}
                  onClick={() => handleSwitchPreviewRole("admin")}
                >
                  Admin Portal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={userRole === "homeowner" ? "default" : "secondary"}
                  onClick={() => handleSwitchPreviewRole("homeowner")}
                >
                  Homeowner Portal
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <Link href="/login">Login</Link>
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <Link href="/register">Register</Link>
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Page Body (extra bottom padding on mobile for bottom nav bar) */}
        <main className="flex-1 p-4 pb-24 sm:p-6 lg:pb-6">{children}</main>

        {/* Mobile-First Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white/95 backdrop-blur lg:hidden"
        >
          <div className="grid grid-cols-5 px-1 py-1.5">
            {visibleNavItems.slice(0, 5).map((item) => {
              const Icon = ICON_MAP[item.icon];
              const effectivePath = pendingHref ?? pathname;
              const isActive =
                effectivePath === item.href ||
                effectivePath.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    if (pathname !== item.href) {
                      setPendingNav({
                        targetHref: item.href,
                        fromPath: pathname,
                      });
                    }
                  }}
                  className={cn(
                    "flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-medium transition-colors",
                    isActive
                      ? "bg-[#DCFCE7] text-[#15803D]"
                      : "text-[#64748B] hover:text-[#1F2937]",
                  )}
                  aria-current={isActive ? "page" : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-full">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
