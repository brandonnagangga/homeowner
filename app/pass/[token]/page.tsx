import { Suspense } from "react";
import { GuestPassCheckInClient } from "@/features/pass/guest-pass-checkin-client";

async function PassContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <GuestPassCheckInClient token={token} />;
}

export default function GuestPassPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F8F6] text-sm text-[#64748B]">
          Loading guest pass...
        </div>
      }
    >
      <PassContent params={params} />
    </Suspense>
  );
}
