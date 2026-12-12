import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { requireApprovedHomeowner } from "@/lib/auth";

async function HomeownerLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const { profile, isPreviewMode } = await requireApprovedHomeowner();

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
