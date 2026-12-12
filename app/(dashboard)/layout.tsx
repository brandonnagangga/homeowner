import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAuthenticatedContext } from "@/lib/auth";

async function AuthenticatedLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const { profile, isPreviewMode } = await requireAuthenticatedContext();

  return (
    <AppShell
      userName={profile.full_name}
      userEmail={profile.email}
      userRole={profile.role}
      isPreviewMode={isPreviewMode}
    >
      {children}
    </AppShell>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-screen bg-[#F5F8F6]">
      <div className="hidden w-64 border-r border-[#E5E7EB] bg-white p-4 lg:block">
        <Skeleton className="mb-6 h-10 w-40" />
        <div className="space-y-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>
      <div className="flex-1 p-6">
        <Skeleton className="mb-6 h-12 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthenticatedLayoutContent>{children}</AuthenticatedLayoutContent>
    </Suspense>
  );
}
