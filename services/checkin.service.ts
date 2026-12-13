import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { evaluateReferenceDistance } from "@/lib/geo";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  formatPersonFullName,
  ServiceError,
} from "@/services/property.service";
import type { GuardCheckInOutInput } from "@/validations/location";

export interface GuardCheckInOutResult {
  message: string;
  personType: "Resident" | "Guest";
  personName: string;
  buildingNo: string;
  unitNo: string;
  hostResidentName?: string;
  action: "check_in" | "check_out";
  recordingMethod: "guard_assisted";
  recordedByName: string;
  recordedAt: string;
}

export interface GuardResidentEntryItem {
  id: string;
  residentCode: string;
  fullName: string;
  buildingNo: string;
  unitNo: string;
  status: string;
  entryStatus: "checked_in" | "checked_out";
  openCheckInAt: string | null;
}

export interface GuardGuestEntryItem {
  visitId: string;
  visitCode: string;
  guestName: string;
  guestMobile: string | null;
  hostResidentName: string;
  buildingNo: string;
  unitNo: string;
  purposeOfVisit: string;
  visitStatus: string;
  entryStatus: "checked_in" | "checked_out";
  openCheckInAt: string | null;
}

export interface GuardConsoleData {
  residents: GuardResidentEntryItem[];
  guestVisits: GuardGuestEntryItem[];
}

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

function incrementPreviewDailySummary(
  dateStr: string,
  field:
    | "resident_check_in_count"
    | "resident_check_out_count"
    | "guest_check_in_count"
    | "guest_check_out_count",
) {
  const store = getPreviewStore();
  let row = store.dailySummaries.find((s) => s.summary_date === dateStr);
  if (!row) {
    row = {
      summary_date: dateStr,
      resident_check_in_count: 0,
      resident_check_out_count: 0,
      guest_check_in_count: 0,
      guest_check_out_count: 0,
    };
    store.dailySummaries.push(row);
  }
  row[field] += 1;
}

export async function getGuardConsoleData(): Promise<GuardConsoleData> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const openResidentLogByResident = new Map<string, string>();
    for (const log of store.residentLogs) {
      if (log.entry_status === "checked_in" && log.check_out_at === null) {
        openResidentLogByResident.set(log.resident_id, log.check_in_at);
      }
    }

    const openGuestLogByVisit = new Map<string, string>();
    for (const log of store.guestLogs) {
      if (log.entry_status === "checked_in" && log.check_out_at === null) {
        openGuestLogByVisit.set(log.guest_visit_id, log.check_in_at);
      }
    }

    const residents: GuardResidentEntryItem[] = store.residents
      .filter((r) => r.status === "active")
      .map((r) => {
        const unit = store.units.find((u) => u.id === r.unit_id);
        const building = unit
          ? store.buildings.find((b) => b.id === unit.building_id)
          : undefined;
        const openCheckInAt = openResidentLogByResident.get(r.id) ?? null;
        return {
          id: r.id,
          residentCode: r.resident_code,
          fullName: formatPersonFullName(r),
          buildingNo: building?.building_no ?? "—",
          unitNo: unit?.unit_no ?? "—",
          status: r.status,
          entryStatus: openCheckInAt ? "checked_in" : "checked_out",
          openCheckInAt,
        };
      });

    const guestVisits: GuardGuestEntryItem[] = store.guestVisits
      .filter(
        (v) => v.visit_status === "checked_in" || v.visit_status === "expected",
      )
      .map((v) => {
        const guest = store.guests.find((g) => g.id === v.guest_id);
        const openCheckInAt = openGuestLogByVisit.get(v.id) ?? null;
        return {
          visitId: v.id,
          visitCode: v.visit_code,
          guestName: guest ? formatPersonFullName(guest) : "Guest",
          guestMobile: guest?.mobile_number ?? null,
          hostResidentName: v.snapshot_host_name,
          buildingNo: v.snapshot_building_no,
          unitNo: v.snapshot_unit_no,
          purposeOfVisit: v.purpose_of_visit,
          visitStatus: v.visit_status,
          entryStatus: openCheckInAt ? "checked_in" : "checked_out",
          openCheckInAt,
        };
      });

    return { residents, guestVisits };
  }

  const supabase = await createServerSupabaseClient();
  const [resResult, unitsResult, bldgsResult, openResLogs, visitsResult, openGuestLogs] =
    await Promise.all([
      supabase
        .from("residents")
        .select("id, resident_code, first_name, middle_name, last_name, suffix, unit_id, status")
        .eq("status", "active")
        .order("last_name", { ascending: true }),
      supabase.from("units").select("id, building_id, unit_no"),
      supabase.from("buildings").select("id, building_no"),
      supabase
        .from("resident_logs")
        .select("resident_id, check_in_at")
        .eq("entry_status", "checked_in")
        .is("check_out_at", null),
      supabase
        .from("guest_visits")
        .select(
          "id, visit_code, guest_id, snapshot_host_name, snapshot_building_no, snapshot_unit_no, purpose_of_visit, visit_status, guests(first_name, middle_name, last_name, suffix, mobile_number)",
        )
        .in("visit_status", ["expected", "checked_in"])
        .order("created_at", { ascending: false }),
      supabase
        .from("guest_logs")
        .select("guest_visit_id, check_in_at")
        .eq("entry_status", "checked_in")
        .is("check_out_at", null),
    ]);

  const bldgMap = new Map(
    (bldgsResult.data ?? []).map((b) => [b.id as string, b.building_no as string]),
  );
  const unitMap = new Map(
    (unitsResult.data ?? []).map((u) => [
      u.id as string,
      {
        unitNo: u.unit_no as string,
        buildingNo: bldgMap.get(u.building_id as string) ?? "—",
      },
    ]),
  );
  const openResMap = new Map(
    (openResLogs.data ?? []).map((l) => [
      l.resident_id as string,
      l.check_in_at as string,
    ]),
  );
  const openGuestMap = new Map(
    (openGuestLogs.data ?? []).map((l) => [
      l.guest_visit_id as string,
      l.check_in_at as string,
    ]),
  );

  const residents: GuardResidentEntryItem[] = (resResult.data ?? []).map((r) => {
    const unit = unitMap.get(r.unit_id as string);
    const openCheckInAt = openResMap.get(r.id as string) ?? null;
    return {
      id: r.id as string,
      residentCode: r.resident_code as string,
      fullName: formatPersonFullName({
        first_name: r.first_name as string,
        middle_name: (r.middle_name as string | null) ?? null,
        last_name: r.last_name as string,
        suffix: (r.suffix as string | null) ?? null,
      }),
      buildingNo: unit?.buildingNo ?? "—",
      unitNo: unit?.unitNo ?? "—",
      status: r.status as string,
      entryStatus: openCheckInAt ? "checked_in" : "checked_out",
      openCheckInAt,
    };
  });

  const guestVisits: GuardGuestEntryItem[] = (visitsResult.data ?? []).map((v) => {
    const g = Array.isArray(v.guests) ? v.guests[0] : v.guests;
    const openCheckInAt = openGuestMap.get(v.id as string) ?? null;
    return {
      visitId: v.id as string,
      visitCode: v.visit_code as string,
      guestName: g
        ? formatPersonFullName({
            first_name: g.first_name as string,
            middle_name: (g.middle_name as string | null) ?? null,
            last_name: g.last_name as string,
            suffix: (g.suffix as string | null) ?? null,
          })
        : "Guest",
      guestMobile: (g?.mobile_number as string | null) ?? null,
      hostResidentName: v.snapshot_host_name as string,
      buildingNo: v.snapshot_building_no as string,
      unitNo: v.snapshot_unit_no as string,
      purposeOfVisit: v.purpose_of_visit as string,
      visitStatus: v.visit_status as string,
      entryStatus: openCheckInAt ? "checked_in" : "checked_out",
      openCheckInAt,
    };
  });

  return { residents, guestVisits };
}

export async function processGuardCheckInOrOut(
  input: GuardCheckInOutInput,
  actor: { id: string; email: string; fullName: string },
): Promise<GuardCheckInOutResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = nowIso.slice(0, 10);
  const guardName = actor.fullName || actor.email;

  // Guard-assisted transactions NEVER use the guard's device GPS as the resident/guest location.
  if (
    !input.coordinates ||
    !Number.isFinite(input.coordinates.latitude) ||
    !Number.isFinite(input.coordinates.longitude)
  ) {
    throw new ServiceError(
      "Turn on device location to record guard check-in or check-out.",
      400,
    );
  }

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const refLoc = store.locations.find((l) => l.status === "active") ?? null;
    const refLocationName = refLoc?.name ?? "Guard Station";
    const geo = evaluateReferenceDistance(
      input.coordinates,
      refLoc ? { latitude: refLoc.latitude, longitude: refLoc.longitude } : null,
    );

    // 1. Guard-Assisted Resident Check-In / Check-Out
    if (input.subject === "resident") {
      const resident = store.residents.find((r) => r.id === input.residentId);
      if (!resident) throw new ServiceError("Resident record not found.", 404);
      if (input.action === "check_in" && resident.status !== "active") {
        throw new ServiceError("Inactive residents cannot check in.", 403);
      }

      const unit = store.units.find((u) => u.id === resident.unit_id);
      const building = unit
        ? store.buildings.find((b) => b.id === unit.building_id)
        : undefined;
      const fullName = formatPersonFullName(resident);
      const buildingNo = building?.building_no ?? "—";
      const unitNo = unit?.unit_no ?? "—";

      const openLog = store.residentLogs.find(
        (l) =>
          l.resident_id === resident.id &&
          l.entry_status === "checked_in" &&
          l.check_out_at === null,
      );

      if (input.action === "check_in") {
        if (openLog) {
          throw new ServiceError("This resident is already checked in.", 409);
        }

        store.residentLogs.unshift({
          id: crypto.randomUUID(),
          resident_id: resident.id,
          unit_id: resident.unit_id,
          snapshot_resident_code: resident.resident_code,
          snapshot_resident_name: fullName,
          snapshot_building_no: buildingNo,
          snapshot_unit_no: unitNo,
          check_in_at: nowIso,
          check_in_location_id: refLoc?.id ?? null,
          snapshot_check_in_location: refLocationName,
          check_in_latitude: geo.latitude,
          check_in_longitude: geo.longitude,
          check_in_distance_km: geo.distanceKm,
          check_in_accuracy_meters: geo.accuracyMeters,
          check_in_location_availability: geo.availability,
          check_out_at: null,
          check_out_location_id: null,
          snapshot_check_out_location: null,
          check_out_latitude: null,
          check_out_longitude: null,
          check_out_distance_km: null,
          check_out_accuracy_meters: null,
          check_out_location_availability: null,
          snapshot_reference_location: refLocationName,
          duration_minutes: null,
          entry_status: "checked_in",
          recording_method: "guard_assisted",
          recorded_by_name: guardName,
          verification_method: "guard_assisted",
          location_verification_status: "not_applicable",
          processed_by: actor.email,
          manual_reason: input.reason || "Guard-assisted resident check-in",
          correction_history: [],
          record_version: 1,
          exported_batch_id: null,
          created_at: nowIso,
          updated_at: nowIso,
        });

        incrementPreviewDailySummary(todayDate, "resident_check_in_count");
        store.auditLogs.unshift({
          id: crypto.randomUUID(),
          actor_email: actor.email,
          action: "Guard-Assisted Resident Check-In",
          entity_type: "resident",
          entity_id: resident.resident_code,
          reason: input.reason || null,
          created_at: nowIso,
        });

        return {
          message: `${fullName} checked in successfully.`,
          personType: "Resident",
          personName: fullName,
          buildingNo,
          unitNo,
          action: "check_in",
          recordingMethod: "guard_assisted",
          recordedByName: guardName,
          recordedAt: nowIso,
        };
      }

      if (!openLog) {
        throw new ServiceError("This resident must check in first.", 409);
      }

      const durationMinutes = Math.max(
        0,
        Math.round(
          (now.getTime() - new Date(openLog.check_in_at).getTime()) / 60000,
        ),
      );
      openLog.check_out_at = nowIso;
      openLog.check_out_location_id = refLoc?.id ?? null;
      openLog.snapshot_check_out_location = refLocationName;
      openLog.check_out_latitude = geo.latitude;
      openLog.check_out_longitude = geo.longitude;
      openLog.check_out_distance_km = geo.distanceKm;
      openLog.check_out_accuracy_meters = geo.accuracyMeters;
      openLog.check_out_location_availability = geo.availability;
      openLog.duration_minutes = durationMinutes;
      openLog.entry_status = "checked_out";
      openLog.updated_at = nowIso;

      incrementPreviewDailySummary(todayDate, "resident_check_out_count");
      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: actor.email,
        action: "Guard-Assisted Resident Check-Out",
        entity_type: "resident",
        entity_id: resident.resident_code,
        reason: input.reason || null,
        created_at: nowIso,
      });

      return {
        message: `${fullName} checked out successfully.`,
        personType: "Resident",
        personName: fullName,
        buildingNo,
        unitNo,
        action: "check_out",
        recordingMethod: "guard_assisted",
        recordedByName: guardName,
        recordedAt: nowIso,
      };
    }

    // 2. Guard-Assisted New Guest Registration + Immediate Check-In
    if (input.subject === "guest_new_checkin") {
      const host = store.residents.find((r) => r.id === input.hostResidentId);
      if (!host) {
        throw new ServiceError(
          "Select an existing registered resident as the host.",
          404,
        );
      }
      if (host.status !== "active") {
        throw new ServiceError(
          "Host resident must be active to receive guests.",
          400,
        );
      }

      const unit = store.units.find((u) => u.id === host.unit_id);
      if (!unit) throw new ServiceError("Host resident unit not found.", 400);
      const building = store.buildings.find((b) => b.id === unit.building_id);
      const hostName = formatPersonFullName(host);
      const buildingNo = building?.building_no ?? "—";
      const unitNo = unit.unit_no;

      let guest = store.guests.find(
        (g) =>
          g.first_name.toLowerCase() === input.firstName.toLowerCase() &&
          g.last_name.toLowerCase() === input.lastName.toLowerCase() &&
          (g.mobile_number ?? "") === (input.mobileNumber ?? ""),
      );

      if (!guest) {
        store.sequences.guest += 1;
        guest = {
          id: crypto.randomUUID(),
          guest_code: `GST-${String(store.sequences.guest).padStart(4, "0")}`,
          first_name: input.firstName,
          middle_name: input.middleName || null,
          last_name: input.lastName,
          suffix: input.suffix || null,
          mobile_number: input.mobileNumber || null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        store.guests.unshift(guest);
      }

      store.sequences.visit += 1;
      const validUntil = new Date(
        now.getTime() + 12 * 60 * 60 * 1000,
      ).toISOString();
      const visit = {
        id: crypto.randomUUID(),
        visit_code: `VIS-${String(store.sequences.visit).padStart(4, "0")}`,
        guest_id: guest.id,
        host_resident_id: host.id,
        unit_id: unit.id,
        snapshot_host_name: hostName,
        snapshot_building_no: buildingNo,
        snapshot_unit_no: unitNo,
        purpose_of_visit: input.purposeOfVisit,
        purpose_notes: input.purposeNotes || null,
        expected_visit_date: todayDate,
        valid_from: nowIso,
        valid_until: validUntil,
        visit_status: "checked_in" as const,
        created_at: nowIso,
        updated_at: nowIso,
      };
      store.guestVisits.unshift(visit);

      const guestName = formatPersonFullName(guest);
      store.guestLogs.unshift({
        id: crypto.randomUUID(),
        guest_visit_id: visit.id,
        guest_id: guest.id,
        host_resident_id: host.id,
        snapshot_guest_code: guest.guest_code,
        snapshot_guest_name: guestName,
        snapshot_host_resident_code: host.resident_code,
        snapshot_host_resident_name: hostName,
        snapshot_building_no: buildingNo,
        snapshot_unit_no: unitNo,
        snapshot_purpose_of_visit: visit.purpose_of_visit,
        check_in_at: nowIso,
        check_in_location_id: refLoc?.id ?? null,
        snapshot_check_in_location: refLocationName,
        check_in_latitude: geo.latitude,
        check_in_longitude: geo.longitude,
        check_in_distance_km: geo.distanceKm,
        check_in_accuracy_meters: geo.accuracyMeters,
        check_in_location_availability: geo.availability,
        check_out_at: null,
        check_out_location_id: null,
        snapshot_check_out_location: null,
        check_out_latitude: null,
        check_out_longitude: null,
        check_out_distance_km: null,
        check_out_accuracy_meters: null,
        check_out_location_availability: null,
        snapshot_reference_location: refLocationName,
        duration_minutes: null,
        entry_status: "checked_in",
        recording_method: "guard_assisted",
        recorded_by_name: guardName,
        verification_method: "guard_assisted",
        location_verification_status: "not_applicable",
        processed_by: actor.email,
        manual_reason: input.reason || "Guard-assisted guest check-in",
        correction_history: [],
        record_version: 1,
        exported_batch_id: null,
        created_at: nowIso,
        updated_at: nowIso,
      });

      incrementPreviewDailySummary(todayDate, "guest_check_in_count");
      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: actor.email,
        action: "Guard-Assisted Guest Check-In",
        entity_type: "guest_visit",
        entity_id: visit.visit_code,
        reason: input.reason || null,
        created_at: nowIso,
      });

      return {
        message: `Guest ${guestName} checked in for ${hostName}.`,
        personType: "Guest",
        personName: guestName,
        buildingNo,
        unitNo,
        hostResidentName: hostName,
        action: "check_in",
        recordingMethod: "guard_assisted",
        recordedByName: guardName,
        recordedAt: nowIso,
      };
    }

    // 3. Guard-Assisted Existing Guest Visit Check-In or Check-Out
    const visit = store.guestVisits.find((v) => v.id === input.guestVisitId);
    if (!visit) throw new ServiceError("Guest visit record not found.", 404);
    const guest = store.guests.find((g) => g.id === visit.guest_id);
    const host = store.residents.find((r) => r.id === visit.host_resident_id);
    const guestName = guest ? formatPersonFullName(guest) : "Guest";

    const openLog = store.guestLogs.find(
      (l) =>
        l.guest_visit_id === visit.id &&
        l.entry_status === "checked_in" &&
        l.check_out_at === null,
    );

    if (input.action === "check_in") {
      if (openLog) {
        throw new ServiceError("This guest is already checked in.", 409);
      }
      if (visit.visit_status === "completed") {
        throw new ServiceError("This guest visit is already completed.", 409);
      }

      store.guestLogs.unshift({
        id: crypto.randomUUID(),
        guest_visit_id: visit.id,
        guest_id: visit.guest_id,
        host_resident_id: visit.host_resident_id,
        snapshot_guest_code: guest?.guest_code ?? "—",
        snapshot_guest_name: guestName,
        snapshot_host_resident_code: host?.resident_code ?? "—",
        snapshot_host_resident_name: visit.snapshot_host_name,
        snapshot_building_no: visit.snapshot_building_no,
        snapshot_unit_no: visit.snapshot_unit_no,
        snapshot_purpose_of_visit: visit.purpose_of_visit,
        check_in_at: nowIso,
        check_in_location_id: refLoc?.id ?? null,
        snapshot_check_in_location: refLocationName,
        check_in_latitude: geo.latitude,
        check_in_longitude: geo.longitude,
        check_in_distance_km: geo.distanceKm,
        check_in_accuracy_meters: geo.accuracyMeters,
        check_in_location_availability: geo.availability,
        check_out_at: null,
        check_out_location_id: null,
        snapshot_check_out_location: null,
        check_out_latitude: null,
        check_out_longitude: null,
        check_out_distance_km: null,
        check_out_accuracy_meters: null,
        check_out_location_availability: null,
        snapshot_reference_location: refLocationName,
        duration_minutes: null,
        entry_status: "checked_in",
        recording_method: "guard_assisted",
        recorded_by_name: guardName,
        verification_method: "guard_assisted",
        location_verification_status: "not_applicable",
        processed_by: actor.email,
        manual_reason: input.reason || "Guard-assisted guest check-in",
        correction_history: [],
        record_version: 1,
        exported_batch_id: null,
        created_at: nowIso,
        updated_at: nowIso,
      });

      visit.visit_status = "checked_in";
      visit.updated_at = nowIso;
      incrementPreviewDailySummary(todayDate, "guest_check_in_count");

      return {
        message: `Guest ${guestName} checked in successfully.`,
        personType: "Guest",
        personName: guestName,
        buildingNo: visit.snapshot_building_no,
        unitNo: visit.snapshot_unit_no,
        hostResidentName: visit.snapshot_host_name,
        action: "check_in",
        recordingMethod: "guard_assisted",
        recordedByName: guardName,
        recordedAt: nowIso,
      };
    }

    if (!openLog) {
      throw new ServiceError("This guest must check in first.", 409);
    }

    const durationMinutes = Math.max(
      0,
      Math.round(
        (now.getTime() - new Date(openLog.check_in_at).getTime()) / 60000,
      ),
    );
    openLog.check_out_at = nowIso;
    openLog.check_out_location_id = refLoc?.id ?? null;
    openLog.snapshot_check_out_location = refLocationName;
    openLog.check_out_latitude = geo.latitude;
    openLog.check_out_longitude = geo.longitude;
    openLog.check_out_distance_km = geo.distanceKm;
    openLog.check_out_accuracy_meters = geo.accuracyMeters;
    openLog.check_out_location_availability = geo.availability;
    openLog.duration_minutes = durationMinutes;
    openLog.entry_status = "checked_out";
    openLog.updated_at = nowIso;

    visit.visit_status = "completed";
    visit.updated_at = nowIso;
    incrementPreviewDailySummary(todayDate, "guest_check_out_count");
    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actor.email,
      action: "Guard-Assisted Guest Check-Out",
      entity_type: "guest_visit",
      entity_id: visit.visit_code,
      reason: input.reason || null,
      created_at: nowIso,
    });

    return {
      message: `Guest ${guestName} checked out successfully.`,
      personType: "Guest",
      personName: guestName,
      buildingNo: visit.snapshot_building_no,
      unitNo: visit.snapshot_unit_no,
      hostResidentName: visit.snapshot_host_name,
      action: "check_out",
      recordingMethod: "guard_assisted",
      recordedByName: guardName,
      recordedAt: nowIso,
    };
  }

  // Live Supabase PostgreSQL path
  const supabase = await createServerSupabaseClient();
  const { data: refLoc } = await supabase
    .from("locations")
    .select("id, name, latitude, longitude")
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  const refLocationName = (refLoc?.name as string | undefined) ?? "Guard Station";
  const geo = evaluateReferenceDistance(
    input.coordinates,
    refLoc
      ? {
          latitude: Number(refLoc.latitude),
          longitude: Number(refLoc.longitude),
        }
      : null,
  );

  if (input.subject === "resident") {
    const { data: resident } = await supabase
      .from("residents")
      .select(
        "id, resident_code, first_name, middle_name, last_name, suffix, unit_id, status",
      )
      .eq("id", input.residentId)
      .maybeSingle();

    if (!resident) throw new ServiceError("Resident record not found.", 404);
    if (input.action === "check_in" && resident.status !== "active") {
      throw new ServiceError("Inactive residents cannot check in.", 403);
    }

    const { data: unit } = await supabase
      .from("units")
      .select("unit_no, building_id")
      .eq("id", resident.unit_id)
      .maybeSingle();
    const { data: bldg } = unit
      ? await supabase
          .from("buildings")
          .select("building_no")
          .eq("id", unit.building_id)
          .maybeSingle()
      : { data: null };

    const fullName = formatPersonFullName({
      first_name: resident.first_name as string,
      middle_name: (resident.middle_name as string | null) ?? null,
      last_name: resident.last_name as string,
      suffix: (resident.suffix as string | null) ?? null,
    });
    const buildingNo = (bldg?.building_no as string | undefined) ?? "—";
    const unitNo = (unit?.unit_no as string | undefined) ?? "—";

    const { data: openLog } = await supabase
      .from("resident_logs")
      .select("id, check_in_at")
      .eq("resident_id", resident.id)
      .eq("entry_status", "checked_in")
      .is("check_out_at", null)
      .maybeSingle();

    if (input.action === "check_in") {
      if (openLog) {
        throw new ServiceError("This resident is already checked in.", 409);
      }

      const { error } = await supabase.from("resident_logs").insert({
        resident_id: resident.id,
        unit_id: resident.unit_id,
        snapshot_resident_code: resident.resident_code,
        snapshot_resident_name: fullName,
        snapshot_building_no: buildingNo,
        snapshot_unit_no: unitNo,
        check_in_at: nowIso,
        check_in_location_id: refLoc?.id ?? null,
        snapshot_check_in_location: refLocationName,
        check_in_latitude: geo.latitude,
        check_in_longitude: geo.longitude,
        check_in_distance_km: geo.distanceKm,
        check_in_accuracy_meters: geo.accuracyMeters,
        check_in_location_availability: geo.availability,
        snapshot_reference_location: refLocationName,
        entry_status: "checked_in",
        recording_method: "guard_assisted",
        recorded_by_name: guardName,
        verification_method: "guard_assisted",
        location_verification_status: "not_applicable",
        processed_by: actor.id,
        manual_reason: input.reason || "Guard-assisted resident check-in",
      });

      if (error) {
        throw new ServiceError(
          error.code === "23505"
            ? "This resident is already checked in."
            : error.message,
          error.code === "23505" ? 409 : 400,
        );
      }

      return {
        message: `${fullName} checked in successfully.`,
        personType: "Resident",
        personName: fullName,
        buildingNo,
        unitNo,
        action: "check_in",
        recordingMethod: "guard_assisted",
        recordedByName: guardName,
        recordedAt: nowIso,
      };
    }

    if (!openLog) {
      throw new ServiceError("This resident must check in first.", 409);
    }

    const durationMinutes = Math.max(
      0,
      Math.round(
        (now.getTime() - new Date(openLog.check_in_at as string).getTime()) /
          60000,
      ),
    );
    const { error } = await supabase
      .from("resident_logs")
      .update({
        check_out_at: nowIso,
        check_out_location_id: refLoc?.id ?? null,
        snapshot_check_out_location: refLocationName,
        check_out_latitude: geo.latitude,
        check_out_longitude: geo.longitude,
        check_out_distance_km: geo.distanceKm,
        check_out_accuracy_meters: geo.accuracyMeters,
        check_out_location_availability: geo.availability,
        duration_minutes: durationMinutes,
        entry_status: "checked_out",
      })
      .eq("id", openLog.id);

    if (error) throw new ServiceError(error.message, 400);

    return {
      message: `${fullName} checked out successfully.`,
      personType: "Resident",
      personName: fullName,
      buildingNo,
      unitNo,
      action: "check_out",
      recordingMethod: "guard_assisted",
      recordedByName: guardName,
      recordedAt: nowIso,
    };
  }

  if (input.subject === "guest_new_checkin") {
    const { data: host } = await supabase
      .from("residents")
      .select(
        "id, resident_code, first_name, middle_name, last_name, suffix, unit_id, status",
      )
      .eq("id", input.hostResidentId)
      .maybeSingle();

    if (!host) {
      throw new ServiceError(
        "Select an existing registered resident as the host.",
        404,
      );
    }
    if (host.status !== "active") {
      throw new ServiceError(
        "Host resident must be active to receive guests.",
        400,
      );
    }

    const { data: unit } = await supabase
      .from("units")
      .select("id, unit_no, building_id")
      .eq("id", host.unit_id)
      .maybeSingle();
    if (!unit) throw new ServiceError("Host resident unit not found.", 400);

    const { data: bldg } = await supabase
      .from("buildings")
      .select("building_no")
      .eq("id", unit.building_id)
      .maybeSingle();

    const hostName = formatPersonFullName({
      first_name: host.first_name as string,
      middle_name: (host.middle_name as string | null) ?? null,
      last_name: host.last_name as string,
      suffix: (host.suffix as string | null) ?? null,
    });
    const buildingNo = (bldg?.building_no as string | undefined) ?? "—";
    const unitNo = unit.unit_no as string;

    const guestCode = `GST-${Date.now().toString().slice(-6)}`;
    const { data: guest, error: guestErr } = await supabase
      .from("guests")
      .insert({
        guest_code: guestCode,
        first_name: input.firstName,
        middle_name: input.middleName || null,
        last_name: input.lastName,
        suffix: input.suffix || null,
        mobile_number: input.mobileNumber || null,
        registered_by: actor.id,
      })
      .select("id, guest_code, first_name, middle_name, last_name, suffix")
      .single();

    if (guestErr || !guest) {
      throw new ServiceError(guestErr?.message ?? "Unable to save guest.", 400);
    }

    const visitCode = `VIS-${Date.now().toString().slice(-6)}`;
    const validUntil = new Date(
      now.getTime() + 12 * 60 * 60 * 1000,
    ).toISOString();

    const { data: visit, error: visitErr } = await supabase
      .from("guest_visits")
      .insert({
        visit_code: visitCode,
        guest_id: guest.id,
        host_resident_id: host.id,
        unit_id: unit.id,
        snapshot_host_name: hostName,
        snapshot_building_no: buildingNo,
        snapshot_unit_no: unitNo,
        purpose_of_visit: input.purposeOfVisit,
        purpose_notes: input.purposeNotes || null,
        expected_visit_date: todayDate,
        valid_from: nowIso,
        valid_until: validUntil,
        visit_status: "checked_in",
        registered_by: actor.id,
      })
      .select("id, visit_code")
      .single();

    if (visitErr || !visit) {
      throw new ServiceError(
        visitErr?.message ?? "Unable to create guest visit.",
        400,
      );
    }

    const guestName = formatPersonFullName({
      first_name: guest.first_name as string,
      middle_name: (guest.middle_name as string | null) ?? null,
      last_name: guest.last_name as string,
      suffix: (guest.suffix as string | null) ?? null,
    });

    const { error: logErr } = await supabase.from("guest_logs").insert({
      guest_visit_id: visit.id,
      guest_id: guest.id,
      host_resident_id: host.id,
      snapshot_guest_code: guest.guest_code,
      snapshot_guest_name: guestName,
      snapshot_host_resident_code: host.resident_code,
      snapshot_host_resident_name: hostName,
      snapshot_building_no: buildingNo,
      snapshot_unit_no: unitNo,
      snapshot_purpose_of_visit: input.purposeOfVisit,
      check_in_at: nowIso,
      check_in_location_id: refLoc?.id ?? null,
      snapshot_check_in_location: refLocationName,
      check_in_latitude: geo.latitude,
      check_in_longitude: geo.longitude,
      check_in_distance_km: geo.distanceKm,
      check_in_accuracy_meters: geo.accuracyMeters,
      check_in_location_availability: geo.availability,
      snapshot_reference_location: refLocationName,
      entry_status: "checked_in",
      recording_method: "guard_assisted",
      recorded_by_name: guardName,
      verification_method: "guard_assisted",
      location_verification_status: "not_applicable",
      processed_by: actor.id,
      manual_reason: input.reason || "Guard-assisted guest check-in",
    });

    if (logErr) throw new ServiceError(logErr.message, 400);

    return {
      message: `Guest ${guestName} checked in for ${hostName}.`,
      personType: "Guest",
      personName: guestName,
      buildingNo,
      unitNo,
      hostResidentName: hostName,
      action: "check_in",
      recordingMethod: "guard_assisted",
      recordedByName: guardName,
      recordedAt: nowIso,
    };
  }

  // Live Supabase: Existing guest visit check-in or check-out
  const { data: visit } = await supabase
    .from("guest_visits")
    .select(
      "id, visit_code, guest_id, host_resident_id, snapshot_host_name, snapshot_building_no, snapshot_unit_no, purpose_of_visit, visit_status, guests(guest_code, first_name, middle_name, last_name, suffix), residents(resident_code)",
    )
    .eq("id", input.guestVisitId)
    .maybeSingle();

  if (!visit) throw new ServiceError("Guest visit record not found.", 404);
  const g = Array.isArray(visit.guests) ? visit.guests[0] : visit.guests;
  const h = Array.isArray(visit.residents)
    ? visit.residents[0]
    : visit.residents;
  const guestName = g
    ? formatPersonFullName({
        first_name: g.first_name as string,
        middle_name: (g.middle_name as string | null) ?? null,
        last_name: g.last_name as string,
        suffix: (g.suffix as string | null) ?? null,
      })
    : "Guest";

  const { data: openLog } = await supabase
    .from("guest_logs")
    .select("id, check_in_at")
    .eq("guest_visit_id", visit.id)
    .eq("entry_status", "checked_in")
    .is("check_out_at", null)
    .maybeSingle();

  if (input.action === "check_in") {
    if (openLog) {
      throw new ServiceError("This guest is already checked in.", 409);
    }
    if (visit.visit_status === "completed") {
      throw new ServiceError("This guest visit is already completed.", 409);
    }

    const { error: logErr } = await supabase.from("guest_logs").insert({
      guest_visit_id: visit.id,
      guest_id: visit.guest_id,
      host_resident_id: visit.host_resident_id,
      snapshot_guest_code: (g?.guest_code as string | undefined) ?? "—",
      snapshot_guest_name: guestName,
      snapshot_host_resident_code:
        (h?.resident_code as string | undefined) ?? "—",
      snapshot_host_resident_name: visit.snapshot_host_name,
      snapshot_building_no: visit.snapshot_building_no,
      snapshot_unit_no: visit.snapshot_unit_no,
      snapshot_purpose_of_visit: visit.purpose_of_visit,
      check_in_at: nowIso,
      check_in_location_id: refLoc?.id ?? null,
      snapshot_check_in_location: refLocationName,
      check_in_latitude: geo.latitude,
      check_in_longitude: geo.longitude,
      check_in_distance_km: geo.distanceKm,
      check_in_accuracy_meters: geo.accuracyMeters,
      check_in_location_availability: geo.availability,
      snapshot_reference_location: refLocationName,
      entry_status: "checked_in",
      recording_method: "guard_assisted",
      recorded_by_name: guardName,
      verification_method: "guard_assisted",
      location_verification_status: "not_applicable",
      processed_by: actor.id,
      manual_reason: input.reason || "Guard-assisted guest check-in",
    });

    if (logErr) throw new ServiceError(logErr.message, 400);

    await supabase
      .from("guest_visits")
      .update({ visit_status: "checked_in" })
      .eq("id", visit.id);

    return {
      message: `Guest ${guestName} checked in successfully.`,
      personType: "Guest",
      personName: guestName,
      buildingNo: visit.snapshot_building_no as string,
      unitNo: visit.snapshot_unit_no as string,
      hostResidentName: visit.snapshot_host_name as string,
      action: "check_in",
      recordingMethod: "guard_assisted",
      recordedByName: guardName,
      recordedAt: nowIso,
    };
  }

  if (!openLog) {
    throw new ServiceError("This guest must check in first.", 409);
  }

  const durationMinutes = Math.max(
    0,
    Math.round(
      (now.getTime() - new Date(openLog.check_in_at as string).getTime()) /
        60000,
    ),
  );
  const { error: outErr } = await supabase
    .from("guest_logs")
    .update({
      check_out_at: nowIso,
      check_out_location_id: refLoc?.id ?? null,
      snapshot_check_out_location: refLocationName,
      check_out_latitude: geo.latitude,
      check_out_longitude: geo.longitude,
      check_out_distance_km: geo.distanceKm,
      check_out_accuracy_meters: geo.accuracyMeters,
      check_out_location_availability: geo.availability,
      duration_minutes: durationMinutes,
      entry_status: "checked_out",
    })
    .eq("id", openLog.id);

  if (outErr) throw new ServiceError(outErr.message, 400);

  await supabase
    .from("guest_visits")
    .update({ visit_status: "completed" })
    .eq("id", visit.id);

  return {
    message: `Guest ${guestName} checked out successfully.`,
    personType: "Guest",
    personName: guestName,
    buildingNo: visit.snapshot_building_no as string,
    unitNo: visit.snapshot_unit_no as string,
    hostResidentName: visit.snapshot_host_name as string,
    action: "check_out",
    recordingMethod: "guard_assisted",
    recordedByName: guardName,
    recordedAt: nowIso,
  };
}
