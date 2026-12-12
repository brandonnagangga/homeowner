import { QrScannerConsole } from "@/features/scanner/qr-scanner-console";
import { requirePermission } from "@/lib/auth";
import { listGuestVisits } from "@/services/guest.service";
import { listLocations } from "@/services/location.service";
import { listResidents } from "@/services/resident.service";

export default async function ScannerPage() {
  await requirePermission("scanner:operate");

  const [locations, residents, guestVisits] = await Promise.all([
    listLocations(),
    listResidents(),
    listGuestVisits(),
  ]);

  return (
    <QrScannerConsole
      locations={locations}
      residents={residents}
      guestVisits={guestVisits}
    />
  );
}
