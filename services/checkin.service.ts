import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { getHostPresence } from "@/services/occupancy.service";
import { commitPresence, requirePresenceLocation } from "@/services/presence-location.service";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  formatPersonFullName,
  ServiceError,
} from "@/services/property.service";
import type { TransportMode } from "@/types/database";
import type { GuardCheckInOutInput } from "@/validations/location";

export interface GuardCheckInOutResult {
  message: string;
  personType: "Resident" | "Guest";
  personName: string;
  residentIds?: string[];
  groupId?: string;
  buildingNo: string;
  unitNo: string;
  hostResidentName?: string;
  action: "check_in" | "check_out";
  recordingMethod: "guard_assisted";
  recordedByName: string;
  recordedAt: string;
  distanceMeters: number;
}

export interface GuardResidentEntryItem {
  id: string;
  homeownerId: string | null;
  residentCode: string;
  fullName: string;
  relationshipToOwner: string;
  buildingNo: string;
  unitNo: string;
  status: string;
  entryStatus: "checked_in" | "checked_out";
  openCheckInAt: string | null;
}

export interface GuardPetOption {
  id: string;
  petName: string;
  petType: string;
}

export interface GuardVehicleOption {
  id: string;
  vehicleType: string;
  makeModel: string | null;
  plateNo: string;
}

export interface GuardGuestEntryItem {
  visitId: string;
  hostResidentId: string;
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
  householdPets: Record<string, GuardPetOption[]>;
  householdVehicles: Record<string, GuardVehicleOption[]>;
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
          homeownerId: r.homeowner_id ?? null,
          residentCode: r.resident_code,
          fullName: formatPersonFullName(r),
          relationshipToOwner: r.relationship_to_owner,
          buildingNo: building?.building_no ?? "—",
          unitNo: unit?.unit_no ?? "—",
          status: r.status,
          entryStatus: openCheckInAt ? "checked_in" : "checked_out",
          openCheckInAt,
        };
      });

    const householdPets: Record<string, GuardPetOption[]> = {};
    for (const pet of store.homeownerPets) {
      if (!householdPets[pet.homeowner_id]) householdPets[pet.homeowner_id] = [];
      householdPets[pet.homeowner_id].push({
        id: pet.id,
        petName: pet.pet_name,
        petType: pet.pet_type,
      });
    }

    const householdVehicles: Record<string, GuardVehicleOption[]> = {};
    for (const v of store.homeownerVehicles) {
      if (!householdVehicles[v.homeowner_id])
        householdVehicles[v.homeowner_id] = [];
      householdVehicles[v.homeowner_id].push({
        id: v.id,
        vehicleType: v.vehicle_type,
        makeModel: v.make_model,
        plateNo: v.plate_number,
      });
    }

    const guestVisits: GuardGuestEntryItem[] = store.guestVisits
      .filter(
        (v) => v.visit_status === "checked_in" || v.visit_status === "expected",
      )
      .map((v) => {
        const guest = store.guests.find((g) => g.id === v.guest_id);
        const openCheckInAt = openGuestLogByVisit.get(v.id) ?? null;
        return {
          visitId: v.id,
          hostResidentId: v.host_resident_id,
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

    return { residents, guestVisits, householdPets, householdVehicles };
  }

  const supabase = await createServerSupabaseClient();
  const [
    resResult,
    unitsResult,
    bldgsResult,
    openResLogs,
    visitsResult,
    openGuestLogs,
    petsResult,
    vehiclesResult,
  ] = await Promise.all([
    supabase
      .from("residents")
      .select(
        "id, homeowner_id, resident_code, first_name, middle_name, last_name, suffix, relationship_to_owner, unit_id, status",
      )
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
        "id, visit_code, guest_id, host_resident_id, snapshot_host_name, snapshot_building_no, snapshot_unit_no, purpose_of_visit, visit_status, guests(first_name, middle_name, last_name, suffix, mobile_number)",
      )
      .in("visit_status", ["expected", "checked_in"])
      .order("created_at", { ascending: false }),
    supabase
      .from("guest_logs")
      .select("guest_visit_id, check_in_at")
      .eq("entry_status", "checked_in")
      .is("check_out_at", null),
    supabase
      .from("homeowner_pets")
      .select("id, homeowner_id, pet_name, pet_type")
      .order("pet_name", { ascending: true }),
    supabase
      .from("homeowner_vehicles")
      .select("id, homeowner_id, vehicle_type, make_model, plate_number")
      .order("created_at", { ascending: false }),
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
      homeownerId: (r.homeowner_id as string | null) ?? null,
      residentCode: r.resident_code as string,
      fullName: formatPersonFullName({
        first_name: r.first_name as string,
        middle_name: (r.middle_name as string | null) ?? null,
        last_name: r.last_name as string,
        suffix: (r.suffix as string | null) ?? null,
      }),
      relationshipToOwner: (r.relationship_to_owner as string) ?? "Resident",
      buildingNo: unit?.buildingNo ?? "—",
      unitNo: unit?.unitNo ?? "—",
      status: r.status as string,
      entryStatus: openCheckInAt ? "checked_in" : "checked_out",
      openCheckInAt,
    };
  });

  const householdPets: Record<string, GuardPetOption[]> = {};
  for (const pet of petsResult.data ?? []) {
    const hId = String(pet.homeowner_id);
    if (!householdPets[hId]) householdPets[hId] = [];
    householdPets[hId].push({
      id: String(pet.id),
      petName: String(pet.pet_name),
      petType: String(pet.pet_type),
    });
  }

  const householdVehicles: Record<string, GuardVehicleOption[]> = {};
  for (const v of vehiclesResult.data ?? []) {
    const hId = String(v.homeowner_id);
    if (!householdVehicles[hId]) householdVehicles[hId] = [];
    householdVehicles[hId].push({
      id: String(v.id),
      vehicleType: String(v.vehicle_type),
      makeModel: (v.make_model as string | null) ?? null,
      plateNo: String(v.plate_number),
    });
  }

  const guestVisits: GuardGuestEntryItem[] = (visitsResult.data ?? []).map((v) => {
    const g = Array.isArray(v.guests) ? v.guests[0] : v.guests;
    const openCheckInAt = openGuestMap.get(v.id as string) ?? null;
    return {
      visitId: v.id as string,
      hostResidentId: String(v.host_resident_id),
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

  return { residents, guestVisits, householdPets, householdVehicles };
}

export async function processGuardCheckInOrOut(
  input: GuardCheckInOutInput,
  actor: { id: string; email: string; fullName: string },
): Promise<GuardCheckInOutResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = nowIso.slice(0, 10);
  const guardName = actor.fullName || actor.email;

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const refLoc = store.locations.find((l) => l.status === "active") ?? null;
    const refLocationName = refLoc?.name ?? "Guard Station";
    const reading = requirePresenceLocation(input.coordinates, refLoc, now);
    const geo = { ...reading, latitude: null, longitude: null };

    // 1. Guard-Assisted Resident Check-In / Check-Out (supports group selection, pets, and transport)
    if (input.subject === "resident") {
      const requestedIds = Array.from(
        new Set(
          input.residentIds && input.residentIds.length > 0
            ? input.residentIds
            : [input.residentId],
        ),
      );
      const targetResidents = requestedIds.map((id) => {
        const res = store.residents.find((r) => r.id === id);
        if (!res) throw new ServiceError("Resident record not found.", 404);
        if (input.action === "check_in" && res.status !== "active") {
          throw new ServiceError("Inactive residents cannot check in.", 403);
        }
        return res;
      });

      const primary = targetResidents[0];
      const homeownerId = primary.homeowner_id ?? null;
      const requestedPetIds = Array.from(new Set(input.petIds ?? []));
      const selectedPets = requestedPetIds.map((petId) => {
        const pet = store.homeownerPets.find(
          (p) =>
            p.id === petId &&
            (!homeownerId || p.homeowner_id === homeownerId),
        );
        if (!pet) throw new ServiceError("Selected pet was not found.", 404);
        return pet;
      });

      const transportMode: TransportMode | null = input.transportMode ?? null;
      const transportOther =
        transportMode === "other" ? input.transportOther?.trim() || null : null;
      let snapshotVehicleId: string | null = null;
      let snapshotVehicleName: string | null = null;
      let snapshotVehicleType: string | null = null;
      let snapshotVehiclePlate: string | null = null;
      if (transportMode === "registered_vehicle" && input.vehicleId) {
        const vehicle = store.homeownerVehicles.find(
          (v) =>
            v.id === input.vehicleId &&
            (!homeownerId || v.homeowner_id === homeownerId),
        );
        if (!vehicle) {
          throw new ServiceError("Selected vehicle was not found.", 404);
        }
        snapshotVehicleId = vehicle.id;
        snapshotVehicleName = vehicle.make_model?.trim() || vehicle.vehicle_type;
        snapshotVehicleType = vehicle.vehicle_type;
        snapshotVehiclePlate = vehicle.plate_number;
      }

      const primaryUnit = store.units.find((u) => u.id === primary.unit_id);
      const primaryBuilding = primaryUnit
        ? store.buildings.find((b) => b.id === primaryUnit.building_id)
        : undefined;
      const primaryBuildingNo = primaryBuilding?.building_no ?? "—";
      const primaryUnitNo = primaryUnit?.unit_no ?? "—";
      const groupId = crypto.randomUUID();
      const targetNames = targetResidents.map((r) => formatPersonFullName(r));
      const displayName =
        targetNames.length === 1
          ? targetNames[0]
          : `${targetNames.length} residents`;

      const openLogByResident = new Map(
        targetResidents
          .map((r) => {
            const log = store.residentLogs.find(
              (l) =>
                l.resident_id === r.id &&
                l.entry_status === "checked_in" &&
                l.check_out_at === null,
            );
            return log ? ([r.id, log] as const) : null;
          })
          .filter((e): e is readonly [string, (typeof store.residentLogs)[number]] =>
            Boolean(e),
          ),
      );

      if (input.action === "check_in") {
        const alreadyIn = targetResidents.filter((r) =>
          openLogByResident.has(r.id),
        );
        if (alreadyIn.length > 0) {
          throw new ServiceError(
            alreadyIn.length === 1
              ? "This resident is already checked in."
              : "One or more selected residents are already checked in.",
            409,
          );
        }

        for (const resident of targetResidents) {
          const unit = store.units.find((u) => u.id === resident.unit_id);
          const building = unit
            ? store.buildings.find((b) => b.id === unit.building_id)
            : undefined;
          const logId = crypto.randomUUID();
          store.residentLogs.unshift({
            id: logId,
            resident_id: resident.id,
            unit_id: resident.unit_id,
            snapshot_resident_code: resident.resident_code,
            snapshot_resident_name: formatPersonFullName(resident),
            snapshot_building_no: building?.building_no ?? "—",
            snapshot_unit_no: unit?.unit_no ?? "—",
            check_in_at: nowIso,
            check_in_location_id: refLoc?.id ?? null,
            snapshot_check_in_location: refLocationName,
            check_in_latitude: geo.latitude,
            check_in_longitude: geo.longitude,
            check_in_distance_km: geo.distanceKm,
            check_in_accuracy_meters: geo.accuracyMeters,
            check_in_location_availability: geo.availability,
            check_in_device_id: input.deviceId ?? null,
            check_out_at: null,
            check_out_location_id: null,
            snapshot_check_out_location: null,
            check_out_latitude: null,
            check_out_longitude: null,
            check_out_distance_km: null,
            check_out_accuracy_meters: null,
            check_out_location_availability: null,
            snapshot_reference_location: refLocationName,
            check_in_group_id: groupId,
            check_out_group_id: null,
            check_in_transport_mode: transportMode,
            check_in_transport_other: transportOther,
            check_in_vehicle_id: snapshotVehicleId,
            snapshot_check_in_vehicle_name: snapshotVehicleName,
            snapshot_check_in_vehicle_type: snapshotVehicleType,
            snapshot_check_in_plate_number: snapshotVehiclePlate,
            check_out_transport_mode: null,
            check_out_transport_other: null,
            check_out_vehicle_id: null,
            snapshot_check_out_vehicle_name: null,
            snapshot_check_out_vehicle_type: null,
            snapshot_check_out_plate_number: null,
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

          for (const pet of selectedPets) {
            store.residentLogPets.push({
              id: crypto.randomUUID(),
              resident_log_id: logId,
              pet_id: pet.id,
              event_type: "check_in",
              snapshot_pet_name: pet.pet_name,
              snapshot_pet_type: pet.pet_type,
              created_at: nowIso,
            });
          }

          incrementPreviewDailySummary(todayDate, "resident_check_in_count");
        }

        store.auditLogs.unshift({
          id: crypto.randomUUID(),
          actor_email: actor.email,
          action: "Guard-Assisted Resident Check-In",
          entity_type: "resident",
          entity_id: primary.resident_code,
          reason: input.reason || null,
          created_at: nowIso,
        });

        return {
          message: `${displayName} checked in successfully.`,
          personType: "Resident",
          personName: displayName,
          residentIds: requestedIds,
          groupId,
          buildingNo: primaryBuildingNo,
          unitNo: primaryUnitNo,
          action: "check_in",
          recordingMethod: "guard_assisted",
          recordedByName: guardName,
          recordedAt: nowIso,
          distanceMeters: reading.distanceMeters,
        };
      }

      const notCheckedIn = targetResidents.filter(
        (r) => !openLogByResident.has(r.id),
      );
      if (notCheckedIn.length > 0) {
        throw new ServiceError(
          notCheckedIn.length === 1
            ? "This resident must check in first."
            : "One or more selected residents are not checked in.",
          409,
        );
      }

      for (const resident of targetResidents) {
        const openLog = openLogByResident.get(resident.id)!;
        const durationMinutes = Math.max(
          0,
          Math.round(
            (now.getTime() - new Date(openLog.check_in_at).getTime()) / 60000,
          ),
        );
        openLog.check_out_at = nowIso;
        openLog.check_out_device_id = input.deviceId ?? null;
        openLog.check_out_recording_method = "guard_assisted";
        openLog.check_out_recorded_by_name = guardName;
        openLog.check_out_location_id = refLoc?.id ?? null;
        openLog.snapshot_check_out_location = refLocationName;
        openLog.check_out_latitude = geo.latitude;
        openLog.check_out_longitude = geo.longitude;
        openLog.check_out_distance_km = geo.distanceKm;
        openLog.check_out_accuracy_meters = geo.accuracyMeters;
        openLog.check_out_location_availability = geo.availability;
        openLog.check_out_group_id = groupId;
        openLog.check_out_transport_mode = transportMode;
        openLog.check_out_transport_other = transportOther;
        openLog.check_out_vehicle_id = snapshotVehicleId;
        openLog.snapshot_check_out_vehicle_name = snapshotVehicleName;
        openLog.snapshot_check_out_vehicle_type = snapshotVehicleType;
        openLog.snapshot_check_out_plate_number = snapshotVehiclePlate;
        openLog.duration_minutes = durationMinutes;
        openLog.entry_status = "checked_out";
        openLog.updated_at = nowIso;

        for (const pet of selectedPets) {
          store.residentLogPets.push({
            id: crypto.randomUUID(),
            resident_log_id: openLog.id,
            pet_id: pet.id,
            event_type: "check_out",
            snapshot_pet_name: pet.pet_name,
            snapshot_pet_type: pet.pet_type,
            created_at: nowIso,
          });
        }

        incrementPreviewDailySummary(todayDate, "resident_check_out_count");
      }

      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: actor.email,
        action: "Guard-Assisted Resident Check-Out",
        entity_type: "resident",
        entity_id: primary.resident_code,
        reason: input.reason || null,
        created_at: nowIso,
      });

      return {
        message: `${displayName} checked out successfully.`,
        personType: "Resident",
        personName: displayName,
        residentIds: requestedIds,
        groupId,
        buildingNo: primaryBuildingNo,
        unitNo: primaryUnitNo,
        action: "check_out",
        recordingMethod: "guard_assisted",
        recordedByName: guardName,
        recordedAt: nowIso,
        distanceMeters: reading.distanceMeters,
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
      if (input.reviewedHostStatus && (await getHostPresence(host.id)).status !== input.reviewedHostStatus) {
        throw new ServiceError("The host presence changed. Review it and try again.", 409);
      }

      const unit = store.units.find((u) => u.id === host.unit_id);
      if (!unit) throw new ServiceError("Host resident unit not found.", 400);
      const building = store.buildings.find((b) => b.id === unit.building_id);
      const hostName = formatPersonFullName(host);
      const buildingNo = building?.building_no ?? "—";
      const unitNo = unit.unit_no;

      const guestCode = input.knownGuestCode?.trim().toUpperCase();
      let guest = guestCode ? store.guests.find(row => row.guest_code === guestCode) : store.guests.find(
        (g) =>
          g.first_name.toLowerCase() === input.firstName.toLowerCase() &&
          g.last_name.toLowerCase() === input.lastName.toLowerCase() &&
          (g.mobile_number ?? "") === (input.mobileNumber ?? ""),
      );
      if (guestCode && !guest) throw new ServiceError("Guest ID not found.", 404);
      if (guest && store.guestLogs.some(log => log.guest_id === guest?.id && log.entry_status === "checked_in" && log.check_out_at === null)) {
        throw new ServiceError("This guest is already checked in.", 409);
      }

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
        check_in_device_id: input.deviceId ?? null,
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
        distanceMeters: reading.distanceMeters,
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
      if (input.reviewedHostStatus && (await getHostPresence(visit.host_resident_id)).status !== input.reviewedHostStatus) {
        throw new ServiceError("The host presence changed. Review it and try again.", 409);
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
        check_in_device_id: input.deviceId ?? null,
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
        distanceMeters: reading.distanceMeters,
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
    openLog.check_out_device_id = input.deviceId ?? null;
    openLog.check_out_recording_method = "guard_assisted";
    openLog.check_out_recorded_by_name = guardName;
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
      distanceMeters: reading.distanceMeters,
    };
  }

  // Live Supabase PostgreSQL path
  const supabase = await createServerSupabaseClient();
  const { data: refLoc } = await supabase
    .from("locations")
    .select("id, name, latitude, longitude")
    .eq("status", "active")
    .order("created_at").order("id")
    .limit(1)
    .maybeSingle();

  const refLocationName = (refLoc?.name as string | undefined) ?? "Guard Station";
  const reading = requirePresenceLocation(input.coordinates, refLoc
    ? { latitude: Number(refLoc.latitude), longitude: Number(refLoc.longitude) }
    : null, new Date());
  const geo = { ...reading, latitude: null, longitude: null };

  if (input.subject === "resident") {
    const requestedIds = Array.from(
      new Set(
        input.residentIds && input.residentIds.length > 0
          ? input.residentIds
          : [input.residentId],
      ),
    );
    const { data: residentRows } = await supabase
      .from("residents")
      .select(
        "id, homeowner_id, resident_code, first_name, middle_name, last_name, suffix, unit_id, status",
      )
      .in("id", requestedIds);

    const residentMap = new Map(
      (residentRows ?? []).map((r) => [String(r.id), r]),
    );
    const targetResidents = requestedIds.map((id) => {
      const res = residentMap.get(id);
      if (!res) throw new ServiceError("Resident record not found.", 404);
      if (input.action === "check_in" && res.status !== "active") {
        throw new ServiceError("Inactive residents cannot check in.", 403);
      }
      return res;
    });

    const primary = targetResidents[0];
    const homeownerId = (primary.homeowner_id as string | null) ?? null;
    const requestedPetIds = Array.from(new Set(input.petIds ?? []));
    const transportMode: TransportMode | null = input.transportMode ?? null;
    const transportOther =
      transportMode === "other" ? input.transportOther?.trim() || null : null;

    const [{ data: petRows }, { data: vehicleRows }, { data: unitRows }] =
      await Promise.all([
        requestedPetIds.length > 0
          ? supabase
              .from("homeowner_pets")
              .select("id, homeowner_id, pet_name, pet_type")
              .in("id", requestedPetIds)
          : Promise.resolve({
              data: [] as Array<{
                id: string;
                homeowner_id: string;
                pet_name: string;
                pet_type: string;
              }>,
            }),
        transportMode === "registered_vehicle" && input.vehicleId
          ? supabase
              .from("homeowner_vehicles")
              .select("id, homeowner_id, vehicle_type, make_model, plate_number")
              .eq("id", input.vehicleId)
              .limit(1)
          : Promise.resolve({
              data: [] as Array<{
                id: string;
                homeowner_id: string;
                vehicle_type: string;
                make_model: string | null;
                plate_number: string;
              }>,
            }),
        supabase
          .from("units")
          .select("id, unit_no, buildings(building_no)")
          .in(
            "id",
            Array.from(new Set(targetResidents.map((r) => String(r.unit_id)))),
          ),
      ]);

    const selectedPets = (petRows ?? []).filter(
      (p) => !homeownerId || String(p.homeowner_id) === homeownerId,
    );
    if (selectedPets.length !== requestedPetIds.length) {
      throw new ServiceError("One or more selected pets were not found.", 404);
    }

    let snapshotVehicleId: string | null = null;
    let snapshotVehicleName: string | null = null;
    let snapshotVehicleType: string | null = null;
    let snapshotVehiclePlate: string | null = null;
    if (transportMode === "registered_vehicle" && input.vehicleId) {
      const v = vehicleRows?.[0];
      if (!v || (homeownerId && String(v.homeowner_id) !== homeownerId)) {
        throw new ServiceError("Selected vehicle was not found.", 404);
      }
      snapshotVehicleId = String(v.id);
      snapshotVehicleName =
        (v.make_model as string | null)?.trim() || String(v.vehicle_type);
      snapshotVehicleType = String(v.vehicle_type);
      snapshotVehiclePlate = String(v.plate_number);
    }

    const unitInfoMap = new Map<string, { buildingNo: string; unitNo: string }>();
    for (const u of unitRows ?? []) {
      const bldgObj = Array.isArray(u.buildings) ? u.buildings[0] : u.buildings;
      unitInfoMap.set(String(u.id), {
        buildingNo: String(bldgObj?.building_no ?? "—"),
        unitNo: String(u.unit_no ?? "—"),
      });
    }

    const primaryUnitInfo = unitInfoMap.get(String(primary.unit_id)) ?? {
      buildingNo: "—",
      unitNo: "—",
    };
    const groupId = crypto.randomUUID();
    const targetNames = targetResidents.map((r) =>
      formatPersonFullName({
        first_name: r.first_name as string,
        middle_name: (r.middle_name as string | null) ?? null,
        last_name: r.last_name as string,
        suffix: (r.suffix as string | null) ?? null,
      }),
    );
    const displayName =
      targetNames.length === 1
        ? targetNames[0]
        : `${targetNames.length} residents`;

    const { data: openLogs } = await supabase
      .from("resident_logs")
      .select("id, resident_id, check_in_at")
      .in("resident_id", requestedIds)
      .eq("entry_status", "checked_in")
      .is("check_out_at", null);

    const openLogByResident = new Map(
      (openLogs ?? []).map((l) => [String(l.resident_id), l]),
    );

    if (input.action === "check_in") {
      const alreadyIn = targetResidents.filter((r) =>
        openLogByResident.has(String(r.id)),
      );
      if (alreadyIn.length > 0) {
        throw new ServiceError(
          alreadyIn.length === 1
            ? "This resident is already checked in."
            : "One or more selected residents are already checked in.",
          409,
        );
      }

      const rowsToInsert = targetResidents.map((resident, idx) => {
        const uInfo = unitInfoMap.get(String(resident.unit_id)) ?? {
          buildingNo: "—",
          unitNo: "—",
        };
        return {
          resident_id: resident.id,
          unit_id: resident.unit_id,
          snapshot_resident_code: resident.resident_code,
          snapshot_resident_name: targetNames[idx],
          snapshot_building_no: uInfo.buildingNo,
          snapshot_unit_no: uInfo.unitNo,
          check_in_at: nowIso,
          check_in_location_id: refLoc?.id ?? null,
          snapshot_check_in_location: refLocationName,
          check_in_latitude: geo.latitude,
          check_in_longitude: geo.longitude,
          check_in_distance_km: geo.distanceKm,
          check_in_accuracy_meters: geo.accuracyMeters,
          check_in_location_availability: geo.availability,
          snapshot_reference_location: refLocationName,
          check_in_group_id: groupId,
          check_in_transport_mode: transportMode,
          check_in_transport_other: transportOther,
          check_in_vehicle_id: snapshotVehicleId,
          snapshot_check_in_vehicle_name: snapshotVehicleName,
          snapshot_check_in_vehicle_type: snapshotVehicleType,
          snapshot_check_in_plate_number: snapshotVehiclePlate,
          entry_status: "checked_in",
          recording_method: "guard_assisted",
          recorded_by_name: guardName,
          verification_method: "guard_assisted",
          location_verification_status: "not_applicable",
          processed_by: actor.id,
          manual_reason: input.reason || "Guard-assisted resident check-in",
        };
      });

      await commitPresence(actor.id, "resident_in", reading, refLoc?.id, input.deviceId, {
        rows: rowsToInsert,
        pets: selectedPets.map(pet => ({ id: String(pet.id), name: String(pet.pet_name), type: String(pet.pet_type) })),
      });

      return {
        message: `${displayName} checked in successfully.`,
        personType: "Resident",
        personName: displayName,
        residentIds: requestedIds,
        groupId,
        buildingNo: primaryUnitInfo.buildingNo,
        unitNo: primaryUnitInfo.unitNo,
        action: "check_in",
        recordingMethod: "guard_assisted",
        recordedByName: guardName,
        recordedAt: nowIso,
        distanceMeters: reading.distanceMeters,
      };
    }

    const notCheckedIn = targetResidents.filter(
      (r) => !openLogByResident.has(String(r.id)),
    );
    if (notCheckedIn.length > 0) {
      throw new ServiceError(
        notCheckedIn.length === 1
          ? "This resident must check in first."
          : "One or more selected residents are not checked in.",
        409,
      );
    }

    const rows = targetResidents.map(resident => {
      const openLog = openLogByResident.get(String(resident.id))!;
      const durationMinutes = Math.max(0, Math.round((now.getTime() - new Date(String(openLog.check_in_at)).getTime()) / 60000));
      return {
        id: String(openLog.id), resident_id: String(resident.id),
        check_out_at: nowIso,
        check_out_location_id: refLoc?.id ?? null,
        snapshot_check_out_location: refLocationName,
        check_out_latitude: geo.latitude,
        check_out_longitude: geo.longitude,
        check_out_distance_km: geo.distanceKm,
        check_out_accuracy_meters: geo.accuracyMeters,
        check_out_location_availability: geo.availability,
        check_out_group_id: groupId,
        check_out_transport_mode: transportMode,
        check_out_transport_other: transportOther,
        check_out_vehicle_id: snapshotVehicleId,
        snapshot_check_out_vehicle_name: snapshotVehicleName,
        snapshot_check_out_vehicle_type: snapshotVehicleType,
        snapshot_check_out_plate_number: snapshotVehiclePlate,
        duration_minutes: durationMinutes,
        entry_status: "checked_out",
      };
    });
    await commitPresence(actor.id, "resident_out", reading, refLoc?.id, input.deviceId, { rows, pets: selectedPets.map(pet => ({ id: String(pet.id), name: String(pet.pet_name), type: String(pet.pet_type) })) });

    return {
      message: `${displayName} checked out successfully.`,
      personType: "Resident",
      personName: displayName,
      residentIds: requestedIds,
      groupId,
      buildingNo: primaryUnitInfo.buildingNo,
      unitNo: primaryUnitInfo.unitNo,
      action: "check_out",
      recordingMethod: "guard_assisted",
      recordedByName: guardName,
      recordedAt: nowIso,
      distanceMeters: reading.distanceMeters,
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

    const { data: knownGuest, error: guestLookupError } = input.knownGuestCode
      ? await supabase.from("guests").select("id, guest_code, first_name, middle_name, last_name, suffix")
          .eq("guest_code", input.knownGuestCode.trim().toUpperCase()).maybeSingle()
      : { data: null, error: null };
    if (guestLookupError) throw new ServiceError("Cannot look up the guest. Try again.", 503);
    if (input.knownGuestCode && !knownGuest) throw new ServiceError("Guest ID not found.", 404);
    const guest = knownGuest ?? {
      guest_code: "GST-" + crypto.randomBytes(6).toString("hex").toUpperCase(),
      first_name: input.firstName,
      middle_name: input.middleName || null,
      last_name: input.lastName,
      suffix: input.suffix || null,
      mobile_number: input.mobileNumber || null,
      registered_by: actor.id,
    };
    const guestName = formatPersonFullName(guest);
    const visitCode = "VIS-" + crypto.randomBytes(6).toString("hex").toUpperCase();
    const validUntil = new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString();
    await commitPresence(actor.id, "guest_new", reading, refLoc?.id, input.deviceId, {
      guest,
      knownGuestId: knownGuest?.id ?? null,
      reviewedHostStatus: input.reviewedHostStatus ?? null,
      visit: {
        visit_code: visitCode,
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
      },
      log: {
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
      },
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
      distanceMeters: reading.distanceMeters,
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

    await commitPresence(actor.id, "guest_in", reading, refLoc?.id, input.deviceId, { reviewedHostStatus: input.reviewedHostStatus, rows: [{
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
    }] });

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
      distanceMeters: reading.distanceMeters,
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
  await commitPresence(actor.id, "guest_out", reading, refLoc?.id, input.deviceId, { rows: [{
      id: openLog.id, guest_visit_id: visit.id,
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
  }] });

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
    distanceMeters: reading.distanceMeters,
  };
}
