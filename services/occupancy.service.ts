import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { residentAccountType, type HostPresence, type Occupant } from "@/lib/occupancy";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/property.service";

type PresenceRow = {
  id: string;
  snapshot_building_no: string;
  snapshot_unit_no: string;
  check_in_at: string;
  recording_method: string;
};
type ResidentRow = PresenceRow & {
  snapshot_resident_name: string;
  snapshot_resident_code: string;
  residents: { relationship_to_owner: string } | null;
};
type GuestRow = PresenceRow & { snapshot_guest_name: string; snapshot_guest_code: string };

function isActive(log: { entry_status: string; check_out_at: string | null }) {
  return log.entry_status === "checked_in" && log.check_out_at === null;
}

function base(row: PresenceRow) {
  return {
    id: row.id,
    buildingNo: row.snapshot_building_no,
    unitNo: row.snapshot_unit_no,
    checkInAt: row.check_in_at,
    checkInMethod: row.recording_method === "guard_assisted" ? "Guard assisted" : "Self-service",
  };
}

function resident(row: ResidentRow): Occupant {
  return {
    ...base(row),
    fullName: row.snapshot_resident_name,
    personCode: row.snapshot_resident_code,
    accountType: residentAccountType(row.residents?.relationship_to_owner),
  };
}

function guest(row: GuestRow): Occupant {
  return { ...base(row), fullName: row.snapshot_guest_name, personCode: row.snapshot_guest_code, accountType: "Guest" };
}

export async function listCurrentOccupants(): Promise<Occupant[]> {
  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    const residents = new Map(store.residents.map(row => [row.id, row]));
    return [
      ...store.residentLogs.filter(isActive).map(row => resident({ ...row, residents: residents.get(row.resident_id) ?? null })),
      ...store.guestLogs.filter(isActive).map(guest),
    ].sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
  }

  const supabase = await createServerSupabaseClient();
  const shared = "id,snapshot_building_no,snapshot_unit_no,check_in_at,recording_method";
  async function readRows(table: "resident_logs" | "guest_logs", columns: string) {
    const rows: unknown[] = [];
    const pageSize = 500;
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await supabase.from(table).select(columns)
        .eq("entry_status", "checked_in").is("check_out_at", null)
        .order("id").range(start, start + pageSize - 1);
      if (error) throw new ServiceError("Cannot load the occupant list. Try again.", 500);
      rows.push(...(data ?? []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  const [residents, guests] = await Promise.all([
    readRows("resident_logs", shared + ",snapshot_resident_name,snapshot_resident_code,residents(relationship_to_owner)"),
    readRows("guest_logs", shared + ",snapshot_guest_name,snapshot_guest_code"),
  ]);
  return [
    ...(residents as ResidentRow[]).map(resident), ...(guests as GuestRow[]).map(guest),
  ].sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
}

function hostPresence(active: string | null, latest: string | null): HostPresence {
  if (active) return { status: "inside", checkInAt: active, checkOutAt: null };
  if (latest) return { status: "checked_out", checkInAt: null, checkOutAt: latest };
  return { status: "no_active", checkInAt: null, checkOutAt: null };
}

export async function getHostPresence(residentId: string): Promise<HostPresence> {
  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    const host = store.residents.find(row => row.id === residentId);
    if (!host) throw new ServiceError("Host resident not found.", 404);
    if (host.status !== "active") return { status: "not_inside", checkInAt: null, checkOutAt: null };
    const logs = store.residentLogs.filter(row => row.resident_id === residentId);
    const active = logs.filter(isActive).map(row => row.check_in_at).sort().at(-1) ?? null;
    const latest = logs.flatMap(row => row.check_out_at ? [row.check_out_at] : []).sort().at(-1) ?? null;
    return hostPresence(active, latest);
  }

  const supabase = await createServerSupabaseClient();
  const { data: host, error: hostError } = await supabase.from("residents")
    .select("status,units(buildings(building_no))").eq("id", residentId).maybeSingle();
  if (hostError) throw new ServiceError("Cannot check the host's presence. Try again.", 503);
  if (!host) throw new ServiceError("Host resident not found.", 404);
  const unit = Array.isArray(host.units) ? host.units[0] : host.units;
  const building = Array.isArray(unit?.buildings) ? unit.buildings[0] : unit?.buildings;
  const scope = await supabase.rpc("can_read_presence_building", { p_building: building?.building_no ?? "" });
  if (scope.error) throw new ServiceError("Cannot check the host's presence. Try again.", 503);
  if (!scope.data) throw new ServiceError("Access not allowed for this building.", 403);
  if (host.status !== "active") return { status: "not_inside", checkInAt: null, checkOutAt: null };
  const [active, latest] = await Promise.all([
    supabase.from("resident_logs").select("check_in_at").eq("resident_id", residentId)
      .eq("entry_status", "checked_in").is("check_out_at", null).order("check_in_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("resident_logs").select("check_out_at").eq("resident_id", residentId).not("check_out_at", "is", null)
      .order("check_out_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (active.error || latest.error) throw new ServiceError("Cannot check the host's presence. Try again.", 503);
  return hostPresence(active.data?.check_in_at ?? null, latest.data?.check_out_at ?? null);
}
