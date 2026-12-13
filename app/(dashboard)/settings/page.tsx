import {
  SettingsManager,
  type SettingsPageData,
} from "@/features/settings/settings-manager";
import { isSetupPreviewAllowed, requirePermission } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listLocations } from "@/services/location.service";

export default async function SettingsPage() {
  await requirePermission("settings:manage");
  const locations = await listLocations();

  let data: SettingsPageData;

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    const totalRows =
      store.buildings.length +
      store.units.length +
      store.homeowners.length +
      store.residents.length +
      store.guests.length +
      store.guestVisits.length +
      store.residentLogs.length +
      store.guestLogs.length +
      store.historicalResidentLogs.length +
      store.historicalGuestLogs.length;

    const openCount =
      store.residentLogs.filter((l) => l.entry_status === "checked_in").length +
      store.guestLogs.filter((l) => l.entry_status === "checked_in").length;

    const completedCount =
      store.residentLogs.filter((l) => l.entry_status === "checked_out")
        .length +
      store.guestLogs.filter((l) => l.entry_status === "checked_out").length;

    data = {
      settings: store.settings,
      stats: {
        totalResidents: store.residents.length,
        totalGuests: store.guests.length,
        residentLogCount: store.residentLogs.length,
        guestLogCount: store.guestLogs.length,
        historicalLogCount:
          store.historicalResidentLogs.length +
          store.historicalGuestLogs.length,
        openEntryCount: openCount,
        completedLogCount: completedCount,
        estimatedUsedMb: Number((totalRows * 0.002 + 0.5).toFixed(2)),
        configuredLimitMb: Number(
          store.settings.configured_storage_limit_mb ?? 500,
        ),
        warningPercent: Number(store.settings.storage_warning_percent ?? 80),
        criticalPercent: Number(store.settings.storage_critical_percent ?? 90),
        lastExportDate: store.exportBatches[0]?.created_at ?? null,
        lastImportDate: store.importBatches[0]?.created_at ?? null,
        lastCleanupDate:
          store.exportBatches.find((b) => b.deleted_at)?.deleted_at ?? null,
        measuredAt: new Date().toISOString(),
      },
      staffAccounts: store.staffAccounts,
      auditLogs: store.auditLogs.slice(0, 50),
    };
  } else {
    const supabase = await createServerSupabaseClient();
    const [settingsRes, profilesRes, auditRes, resCount, guestCount] =
      await Promise.all([
        supabase.from("settings").select("key, value"),
        supabase
          .from("profiles")
          .select("id, full_name, email, role, is_active")
          .order("full_name"),
        supabase
          .from("audit_logs")
          .select("id, actor_email, action, entity_type, entity_id, reason, created_at")
          .order("created_at", { ascending: false })
          .limit(50),
        supabase.from("residents").select("id", { count: "exact", head: true }),
        supabase.from("guests").select("id", { count: "exact", head: true }),
      ]);

    const settingsMap: Record<string, string | number> = {};
    for (const row of settingsRes.data ?? []) {
      settingsMap[row.key as string] = row.value as string | number;
    }

    data = {
      settings: settingsMap,
      stats: {
        totalResidents: resCount.count ?? 0,
        totalGuests: guestCount.count ?? 0,
        residentLogCount: 0,
        guestLogCount: 0,
        historicalLogCount: 0,
        openEntryCount: 0,
        completedLogCount: 0,
        estimatedUsedMb: 1.0,
        configuredLimitMb: Number(
          settingsMap.configured_storage_limit_mb ?? 500,
        ),
        warningPercent: Number(settingsMap.storage_warning_percent ?? 80),
        criticalPercent: Number(settingsMap.storage_critical_percent ?? 90),
        lastExportDate: null,
        lastImportDate: null,
        lastCleanupDate: null,
        measuredAt: new Date().toISOString(),
      },
      staffAccounts: (profilesRes.data ?? []) as SettingsPageData["staffAccounts"],
      auditLogs: (auditRes.data ?? []) as SettingsPageData["auditLogs"],
    };
  }

  return <SettingsManager data={data} initialLocations={locations} />;
}
