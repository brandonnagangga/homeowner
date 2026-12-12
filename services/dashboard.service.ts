import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface DashboardSummary {
  totalResidents: number;
  residentsCheckedIn: number;
  guestsCheckedIn: number;
  todayCheckIns: number;
  todayCheckOuts: number;
  dailyActivity: Array<{
    date: string;
    checkIns: number;
    checkOuts: number;
  }>;
  recentActivity: Array<{
    id: string;
    personName: string;
    personType: "Resident" | "Guest";
    unitLabel: string;
    status: "Checked In" | "Checked Out";
    timestamp: string;
  }>;
  databaseConnected: boolean;
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  if (!isSupabaseConfigured()) {
    if (isSetupPreviewAllowed()) {
      const store = getPreviewStore();
      const todayDate = new Date().toISOString().slice(0, 10);

      const resCheckedIn = store.residentLogs.filter(
        (l) => l.entry_status === "checked_in" && l.check_out_at === null,
      ).length;
      const guestCheckedIn = store.guestLogs.filter(
        (l) => l.entry_status === "checked_in" && l.check_out_at === null,
      ).length;

      const todayCheckIns =
        store.residentLogs.filter((l) => l.check_in_at.startsWith(todayDate))
          .length +
        store.guestLogs.filter((l) => l.check_in_at.startsWith(todayDate))
          .length;

      const todayCheckOuts =
        store.residentLogs.filter((l) =>
          (l.check_out_at ?? "").startsWith(todayDate),
        ).length +
        store.guestLogs.filter((l) =>
          (l.check_out_at ?? "").startsWith(todayDate),
        ).length;

      const recentActivity = [
        ...store.residentLogs.slice(0, 5).map((l) => ({
          id: l.id,
          personName: l.snapshot_resident_name,
          personType: "Resident" as const,
          unitLabel: `Building ${l.snapshot_building_no} · Unit ${l.snapshot_unit_no}`,
          status:
            l.entry_status === "checked_in"
              ? ("Checked In" as const)
              : ("Checked Out" as const),
          timestamp: l.check_out_at ?? l.check_in_at,
        })),
        ...store.guestLogs.slice(0, 5).map((l) => ({
          id: l.id,
          personName: l.snapshot_guest_name,
          personType: "Guest" as const,
          unitLabel: `Guest · Building ${l.snapshot_building_no} · Unit ${l.snapshot_unit_no}`,
          status:
            l.entry_status === "checked_in"
              ? ("Checked In" as const)
              : ("Checked Out" as const),
          timestamp: l.check_out_at ?? l.check_in_at,
        })),
      ]
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 6);

      const dailyActivity = store.dailySummaries
        .slice(-7)
        .map((s) => ({
          date: s.summary_date.slice(5),
          checkIns: s.resident_check_in_count + s.guest_check_in_count,
          checkOuts: s.resident_check_out_count + s.guest_check_out_count,
        }));

      return {
        totalResidents: store.residents.filter((r) => r.status === "active")
          .length,
        residentsCheckedIn: resCheckedIn,
        guestsCheckedIn: guestCheckedIn,
        todayCheckIns,
        todayCheckOuts,
        dailyActivity,
        recentActivity,
        databaseConnected: false,
      };
    }

    return {
      totalResidents: 0,
      residentsCheckedIn: 0,
      guestsCheckedIn: 0,
      todayCheckIns: 0,
      todayCheckOuts: 0,
      dailyActivity: [],
      recentActivity: [],
      databaseConnected: false,
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayIso = todayStart.toISOString();

    const [
      residentsCount,
      openResidentsCount,
      openGuestsCount,
      todayResIn,
      todayGuestIn,
      todayResOut,
      todayGuestOut,
      recentResLogs,
      recentGuestLogs,
      summariesRes,
    ] = await Promise.all([
      supabase
        .from("residents")
        .select("id", { count: "exact", head: true })
        .eq("status", "active"),
      supabase
        .from("resident_logs")
        .select("id", { count: "exact", head: true })
        .eq("entry_status", "checked_in")
        .is("check_out_at", null),
      supabase
        .from("guest_logs")
        .select("id", { count: "exact", head: true })
        .eq("entry_status", "checked_in")
        .is("check_out_at", null),
      supabase
        .from("resident_logs")
        .select("id", { count: "exact", head: true })
        .gte("check_in_at", todayIso),
      supabase
        .from("guest_logs")
        .select("id", { count: "exact", head: true })
        .gte("check_in_at", todayIso),
      supabase
        .from("resident_logs")
        .select("id", { count: "exact", head: true })
        .gte("check_out_at", todayIso),
      supabase
        .from("guest_logs")
        .select("id", { count: "exact", head: true })
        .gte("check_out_at", todayIso),
      supabase
        .from("resident_logs")
        .select(
          "id, snapshot_resident_name, snapshot_building_no, snapshot_unit_no, entry_status, check_in_at, check_out_at",
        )
        .order("check_in_at", { ascending: false })
        .limit(5),
      supabase
        .from("guest_logs")
        .select(
          "id, snapshot_guest_name, snapshot_building_no, snapshot_unit_no, entry_status, check_in_at, check_out_at",
        )
        .order("check_in_at", { ascending: false })
        .limit(5),
      supabase
        .from("daily_summaries")
        .select("*")
        .order("summary_date", { ascending: false })
        .limit(7),
    ]);

    const resItems = (recentResLogs.data ?? []).map((row) => ({
      id: row.id as string,
      personName: row.snapshot_resident_name as string,
      personType: "Resident" as const,
      unitLabel: `Building ${row.snapshot_building_no} · Unit ${row.snapshot_unit_no}`,
      status:
        row.entry_status === "checked_in"
          ? ("Checked In" as const)
          : ("Checked Out" as const),
      timestamp: (row.check_out_at ?? row.check_in_at) as string,
    }));

    const guestItems = (recentGuestLogs.data ?? []).map((row) => ({
      id: row.id as string,
      personName: row.snapshot_guest_name as string,
      personType: "Guest" as const,
      unitLabel: `Guest · Building ${row.snapshot_building_no} · Unit ${row.snapshot_unit_no}`,
      status:
        row.entry_status === "checked_in"
          ? ("Checked In" as const)
          : ("Checked Out" as const),
      timestamp: (row.check_out_at ?? row.check_in_at) as string,
    }));

    const recentActivity = [...resItems, ...guestItems]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 6);

    const dailyActivity = (summariesRes.data ?? [])
      .reverse()
      .map((s) => ({
        date: String(s.summary_date).slice(5),
        checkIns:
          (s.resident_check_in_count as number) +
          (s.guest_check_in_count as number),
        checkOuts:
          (s.resident_check_out_count as number) +
          (s.guest_check_out_count as number),
      }));

    return {
      totalResidents: residentsCount.count ?? 0,
      residentsCheckedIn: openResidentsCount.count ?? 0,
      guestsCheckedIn: openGuestsCount.count ?? 0,
      todayCheckIns: (todayResIn.count ?? 0) + (todayGuestIn.count ?? 0),
      todayCheckOuts: (todayResOut.count ?? 0) + (todayGuestOut.count ?? 0),
      dailyActivity,
      recentActivity,
      databaseConnected: true,
    };
  } catch {
    return {
      totalResidents: 0,
      residentsCheckedIn: 0,
      guestsCheckedIn: 0,
      todayCheckIns: 0,
      todayCheckOuts: 0,
      dailyActivity: [],
      recentActivity: [],
      databaseConnected: false,
    };
  }
}
