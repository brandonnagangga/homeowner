import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { formatDistanceKm } from "@/lib/geo";
import { getLogbookOverview } from "@/services/logbook.service";

export interface ActivityNotificationItem {
  id: string;
  personType: "Resident" | "Guest";
  personName: string;
  action: "Checked In" | "Checked Out";
  property: string;
  detail: string;
  method: "Self-Service" | "Guard-Assisted";
  guardName: string | null;
  timestamp: string;
}

export async function GET() {
  const auth = await requireApiPermission("logbook:read");
  if (!auth.ok) return auth.response;

  const overview = await getLogbookOverview();

  const residentItems: ActivityNotificationItem[] = overview.residentLogs
    .slice(0, 15)
    .map((l) => {
      const isOut = l.entry_status === "checked_out" && l.check_out_at;
      const dist = isOut ? l.check_out_distance_km : l.check_in_distance_km;
      const refName =
        l.snapshot_reference_location ?? l.snapshot_check_in_location;
      const detail =
        dist !== null
          ? `${formatDistanceKm(dist)} from ${refName}`
          : l.recording_method === "guard_assisted"
            ? `Guard: ${l.recorded_by_name ?? "Staff"}`
            : refName;

      return {
        id: `res-${l.id}`,
        personType: "Resident",
        personName: l.snapshot_resident_name,
        action: isOut ? "Checked Out" : "Checked In",
        property: `Bldg ${l.snapshot_building_no} · Unit ${l.snapshot_unit_no}`,
        detail,
        method:
          l.recording_method === "guard_assisted"
            ? "Guard-Assisted"
            : "Self-Service",
        guardName: l.recorded_by_name ?? null,
        timestamp: isOut ? l.check_out_at! : l.check_in_at,
      };
    });

  const guestItems: ActivityNotificationItem[] = overview.guestLogs
    .slice(0, 15)
    .map((g) => {
      const isOut = g.entry_status === "checked_out" && g.check_out_at;
      return {
        id: `gst-${g.id}`,
        personType: "Guest",
        personName: g.snapshot_guest_name,
        action: isOut ? "Checked Out" : "Checked In",
        property: `Bldg ${g.snapshot_building_no} · Unit ${g.snapshot_unit_no}`,
        detail: `Host: ${g.snapshot_host_resident_name} · ${g.snapshot_purpose_of_visit}`,
        method:
          g.recording_method === "guard_assisted"
            ? "Guard-Assisted"
            : "Self-Service",
        guardName: g.recorded_by_name ?? null,
        timestamp: isOut ? g.check_out_at! : g.check_in_at,
      };
    });

  const items = [...residentItems, ...guestItems]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 20);

  return NextResponse.json({ data: items });
}
