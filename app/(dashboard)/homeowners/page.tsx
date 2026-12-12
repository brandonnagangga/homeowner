import { HomeownersManager } from "@/features/homeowners/homeowners-manager";
import { requirePermission } from "@/lib/auth";
import { listHomeowners, listUnits } from "@/services/property.service";

export default async function HomeownersPage() {
  await requirePermission("homeowners:manage");

  const [homeowners, units] = await Promise.all([
    listHomeowners(),
    listUnits(),
  ]);

  return (
    <HomeownersManager initialHomeowners={homeowners} initialUnits={units} />
  );
}
