import { LocationsManager } from "@/features/locations/locations-manager";
import { requirePermission } from "@/lib/auth";
import { listLocations } from "@/services/location.service";

export default async function LocationsPage() {
  await requirePermission("locations:manage");
  const locations = await listLocations();
  return <LocationsManager initialLocations={locations} />;
}
