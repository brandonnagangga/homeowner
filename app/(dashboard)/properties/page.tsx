import { PropertiesManager } from "@/features/properties/properties-manager";
import { requirePermission } from "@/lib/auth";
import {
  listBuildings,
  listHomeowners,
  listUnits,
} from "@/services/property.service";

export default async function PropertiesPage() {
  await requirePermission("properties:manage");

  const [buildings, units, homeowners] = await Promise.all([
    listBuildings(),
    listUnits(),
    listHomeowners(),
  ]);

  return (
    <PropertiesManager
      initialBuildings={buildings}
      initialUnits={units}
      initialHomeowners={homeowners}
    />
  );
}
