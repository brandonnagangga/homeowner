import { ResidentsManager } from "@/features/residents/residents-manager";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import {
  listBuildings,
  listHomeowners,
  listUnits,
} from "@/services/property.service";
import { listResidents } from "@/services/resident.service";

export default async function ResidentsPage() {
  const { profile } = await requirePermission("residents:read_basic");
  const canManage = hasPermission(profile.role, "residents:manage");

  const [residents, buildings, units, homeowners] = await Promise.all([
    listResidents(),
    listBuildings(),
    listUnits(),
    listHomeowners(),
  ]);

  return (
    <ResidentsManager
      initialResidents={residents}
      buildings={buildings}
      units={units}
      homeowners={homeowners}
      canManage={canManage}
    />
  );
}
