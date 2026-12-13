import { Suspense } from "react";
import { connection } from "next/server";
import { Building2 } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { requireHomeownerForSetup } from "@/lib/auth";

async function HomeownerLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const { profile, isPreviewMode } = await requireHomeownerForSetup();

  // During Step 2 onboarding, hide the portal sidebar so the homeowner completes setup first
  if (profile.onboarding_completed === false) {
    return (
      <div className="min-h-screen bg-[#F5F8F6] text-[#1F2937]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#15803D] text-white">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-[#111827]">
                Resident Portal
              </span>
              <span className="block text-xs font-semibold text-[#15803D]">
                Account Setup
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-semibold text-[#4B5563] sm:inline">
              {profile.email}
            </span>
            <SignOutButton />
          </div>
        </header>
        <main className="p-4 sm:p-6">{children}</main>
      </div>
    );
  }

  return (
    <AppShell
      userName={profile.full_name}
      userEmail={profile.email}
      userRole="homeowner"
      isPreviewMode={isPreviewMode}
    >
      {children}
    </AppShell>
  );
}

export default function HomeownerPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F8F6] p-6">
          <Skeleton className="h-14 w-full" />
        </div>
      }
    >
      <HomeownerLayoutContent>{children}</HomeownerLayoutContent>
    </Suspense>
  );
}
