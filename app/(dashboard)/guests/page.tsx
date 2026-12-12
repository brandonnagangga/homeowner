import { GuestsManager } from "@/features/guests/guests-manager";
import { requirePermission } from "@/lib/auth";
import { listGuestVisits } from "@/services/guest.service";
import { listResidents } from "@/services/resident.service";

export default async function GuestsPage() {
  await requirePermission("guests:manage");

  const [visits, residents] = await Promise.all([
    listGuestVisits(),
    listResidents(),
  ]);

  return <GuestsManager initialVisits={visits} residents={residents} />;
}
