import { ReportsView } from "@/features/reports/reports-view";
import { requirePermission } from "@/lib/auth";
import { getLogbookOverview } from "@/services/logbook.service";
import { listResidents } from "@/services/resident.service";

export default async function ReportsPage() {
  await requirePermission("reports:view");

  const [residents, logbook] = await Promise.all([
    listResidents(),
    getLogbookOverview(),
  ]);

  return <ReportsView residents={residents} logbook={logbook} />;
}
