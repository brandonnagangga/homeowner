import { Suspense } from "react";
import { connection } from "next/server";
import { Skeleton } from "@/components/ui/skeleton";
import { CurrentlyInsideView } from "@/features/occupancy/currently-inside-view";
import { requirePermission } from "@/lib/auth";
import { listCurrentOccupants } from "@/services/occupancy.service";

async function OccupantList() {
  await connection();
  await requirePermission("occupancy:read");
  return <CurrentlyInsideView initialRows={await listCurrentOccupants()} />;
}

export default function CurrentlyInsidePage() {
  return (
    <Suspense fallback={<div role="status" aria-label="Loading current occupants" className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-32 w-full" /></div>}>
      <OccupantList />
    </Suspense>
  );
}
