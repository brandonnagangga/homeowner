import { LogbookManager } from "@/features/logbook/logbook-manager";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getLogbookOverview } from "@/services/logbook.service";

export default async function LogbookPage() {
  const { profile } = await requirePermission("logbook:read");
  const data = await getLogbookOverview();

  return (
    <LogbookManager
      initialData={data}
      canExportAndDelete={hasPermission(profile.role, "exports:manage")}
    />
  );
}
