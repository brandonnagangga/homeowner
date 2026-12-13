import crypto from "node:crypto";
import { isSetupPreviewAllowed, PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewGuestLogRow,
  type PreviewHomeownerPetRow,
  type PreviewHomeownerVehicleRow,
  type PreviewResidentLogRow,
} from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  evaluateReferenceDistance,
  formatDistanceKm,
  type LocationReading,
} from "@/lib/geo";
import {
  registerGuestVisit,
  type GuestVisitListItem,
} from "@/services/guest.service";
import {
  formatPersonFullName,
  ServiceError,
} from "@/services/property.service";
import { createResident } from "@/services/resident.service";
import type { ResidentRow } from "@/types/database";
import type { RegisterGuestVisitInput } from "@/validations/guest";
import type { CreateResidentInput } from "@/validations/resident";

export interface HomeownerPortalContext {
  homeownerId: string;
  homeownerName: string;
  primaryResidentId: string | null;
  buildingNo: string;
  unitNo: string;
  units: Array<{
    unitId: string;
    buildingNo: string;
    unitNo: string;
  }>;
  referenceLocation: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    allowedRadiusMeters: number;
  } | null;
  currentEntryStatus: "checked_in" | "checked_out";
  checkedInResidentIds: string[];
  openCheckInAt: string | null;
  lastDistanceLabel: string;
  residents: Array<ResidentRow & { fullName: string; buildingNo: string; unitNo: string }>;
  vehicles: PreviewHomeownerVehicleRow[];
  pets: PreviewHomeownerPetRow[];
  guestVisits: GuestVisitListItem[];
  residentLogs: PreviewResidentLogRow[];
  guestLogs: PreviewGuestLogRow[];
}

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

export function ensurePreviewHomeownerSeed(): void {
  if (!isPreviewModeActive()) return;
  const store = getPreviewStore();

  const hasPreviewHomeowner = store.homeowners.some(
    (h) => h.id === PREVIEW_HOMEOWNER_ID,
  );
  if (hasPreviewHomeowner) return;

  const now = new Date().toISOString();
  let b1 = store.buildings.find((b) => b.building_no === "1");
  if (!b1) {
    store.sequences.building += 1;
    b1 = {
      id: crypto.randomUUID(),
      building_code: `BLDG-${String(store.sequences.building).padStart(4, "0")}`,
      building_no: "1",
      building_name: "Main Building",
      description: "Primary residential building",
      status: "active",
      created_at: now,
      updated_at: now,
    };
    store.buildings.push(b1);
  }

  let u204 = store.units.find(
    (u) => u.building_id === b1.id && u.unit_no === "204",
  );
  if (!u204) {
    store.sequences.unit += 1;
    u204 = {
      id: crypto.randomUUID(),
      unit_code: `UNIT-${String(store.sequences.unit).padStart(4, "0")}`,
      building_id: b1.id,
      unit_no: "204",
      status: "active",
      created_at: now,
      updated_at: now,
    };
    store.units.push(u204);
  }

  store.sequences.homeowner += 1;
  store.homeowners.push({
    id: PREVIEW_HOMEOWNER_ID,
    homeowner_code: `OWN-${String(store.sequences.homeowner).padStart(4, "0")}`,
    last_name: "Dela Cruz",
    first_name: "Juan",
    middle_name: null,
    suffix: null,
    mobile_number: "09171234567",
    email: "homeowner.preview@local.test",
    status: "active",
    created_at: now,
    updated_at: now,
  });

  store.unitOwners.push({
    id: crypto.randomUUID(),
    unit_id: u204.id,
    homeowner_id: PREVIEW_HOMEOWNER_ID,
    ownership_start_date: now.slice(0, 10),
    ownership_end_date: null,
    is_current: true,
    created_at: now,
    updated_at: now,
  });

  store.sequences.resident += 1;
  const primaryResidentId = crypto.randomUUID();
  store.residents.push({
    id: primaryResidentId,
    resident_code: `RES-${String(store.sequences.resident).padStart(4, "0")}`,
    unit_id: u204.id,
    homeowner_id: PREVIEW_HOMEOWNER_ID,
    relationship_to_owner: "Owner",
    last_name: "Dela Cruz",
    first_name: "Juan",
    middle_name: null,
    suffix: null,
    date_of_birth: null,
    gender: "Male",
    civil_status: "Married",
    mobile_number: "09171234567",
    email: "homeowner.preview@local.test",
    company_name: null,
    position: null,
    work_address: null,
    date_accomplished: now.slice(0, 10),
    status: "active",
    registered_by: null,
    created_at: now,
    updated_at: now,
  });

  if (store.locations.length === 0) {
    store.sequences.location += 1;
    store.locations.push({
      id: crypto.randomUUID(),
      location_code: `LOC-${String(store.sequences.location).padStart(4, "0")}`,
      name: "Main Building Entrance",
      description: "Primary reference location for distance monitoring",
      latitude: 14.5995,
      longitude: 120.9842,
      allowed_radius_meters: 50,
      allowed_transaction_type: "both",
      status: "active",
      created_at: now,
      updated_at: now,
    });
  }
}

async function verifyHomeownerOwnsUnit(
  homeownerId: string,
  unitId: string,
): Promise<void> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const owns = store.unitOwners.some(
      (uo) =>
        uo.homeowner_id === homeownerId &&
        uo.unit_id === unitId &&
        uo.is_current,
    );
    if (!owns) {
      throw new ServiceError(
        "Access not allowed. You can only manage records under your assigned unit.",
        403,
      );
    }
    return;
  }

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("unit_owners")
    .select("id")
    .eq("homeowner_id", homeownerId)
    .eq("unit_id", unitId)
    .eq("is_current", true)
    .maybeSingle();

  if (!data) {
    throw new ServiceError(
      "Access not allowed. You can only manage records under your assigned unit.",
      403,
    );
  }
}

export async function getHomeownerPortalContext(
  homeownerId: string,
): Promise<HomeownerPortalContext> {
  if (!isPreviewModeActive()) {
    const supabase = await createServerSupabaseClient();

    const [
      { data: homeownerRow },
      { data: ownedUnitRows },
      { data: residentRows },
      { data: locationRows },
      { data: vehicleRows },
      { data: petRows },
    ] = await Promise.all([
      supabase
        .from("homeowners")
        .select("id, first_name, middle_name, last_name, suffix")
        .eq("id", homeownerId)
        .maybeSingle(),
      supabase
        .from("unit_owners")
        .select("unit_id, units(id, unit_no, buildings(building_no))")
        .eq("homeowner_id", homeownerId)
        .eq("is_current", true),
      supabase
        .from("residents")
        .select("*")
        .eq("homeowner_id", homeownerId)
        .order("created_at", { ascending: true }),
      supabase
        .from("locations")
        .select("id, name, latitude, longitude, allowed_radius_meters, status")
        .eq("status", "active")
        .limit(1),
      supabase
        .from("homeowner_vehicles")
        .select("*")
        .eq("homeowner_id", homeownerId)
        .order("created_at", { ascending: false }),
      supabase
        .from("homeowner_pets")
        .select("*")
        .eq("homeowner_id", homeownerId)
        .order("created_at", { ascending: false }),
    ]);

    const ownedUnits = (ownedUnitRows ?? [])
      .map((row) => {
        const unitObj = Array.isArray(row.units) ? row.units[0] : row.units;
        if (!unitObj) return null;
        const bldgObj = Array.isArray(unitObj.buildings)
          ? unitObj.buildings[0]
          : unitObj.buildings;
        return {
          unitId: String(unitObj.id),
          buildingNo: String(bldgObj?.building_no ?? "—"),
          unitNo: String(unitObj.unit_no ?? "—"),
        };
      })
      .filter((u): u is NonNullable<typeof u> => u !== null);

    const unitMap = new Map(ownedUnits.map((u) => [u.unitId, u]));
    const residents = ((residentRows ?? []) as ResidentRow[]).map((r) => {
      const u = unitMap.get(r.unit_id);
      return {
        ...r,
        fullName: formatPersonFullName(r),
        buildingNo: u?.buildingNo ?? "—",
        unitNo: u?.unitNo ?? "—",
      };
    });

    const residentIds = residents.map((r) => r.id);
    const primaryResident = residents[0] ?? null;

    let residentLogs: PreviewResidentLogRow[] = [];
    let guestLogs: PreviewGuestLogRow[] = [];
    if (residentIds.length > 0) {
      const [{ data: rLogs }, { data: gLogs }] = await Promise.all([
        supabase
          .from("resident_logs")
          .select("*")
          .in("resident_id", residentIds)
          .order("check_in_at", { ascending: false })
          .limit(50),
        supabase
          .from("guest_logs")
          .select("*")
          .in("host_resident_id", residentIds)
          .order("check_in_at", { ascending: false })
          .limit(50),
      ]);
      residentLogs = (rLogs ?? []) as PreviewResidentLogRow[];
      guestLogs = (gLogs ?? []) as PreviewGuestLogRow[];
    }

    const openLogs = residentLogs.filter(
      (l) => l.entry_status === "checked_in" && l.check_out_at === null,
    );
    const checkedInResidentIds = Array.from(
      new Set(openLogs.map((l) => l.resident_id)),
    );
    const openLog = primaryResident
      ? openLogs.find((l) => l.resident_id === primaryResident.id)
      : openLogs[0];

    const activeLocation = locationRows?.[0] ?? null;
    const latestLog = residentLogs[0];
    const lastDistance =
      latestLog?.entry_status === "checked_out"
        ? latestLog.check_out_distance_km
        : latestLog?.check_in_distance_km;

    return {
      homeownerId,
      homeownerName: homeownerRow
        ? formatPersonFullName(homeownerRow)
        : "Homeowner",
      primaryResidentId: primaryResident?.id ?? null,
      buildingNo: ownedUnits[0]?.buildingNo ?? primaryResident?.buildingNo ?? "—",
      unitNo: ownedUnits[0]?.unitNo ?? primaryResident?.unitNo ?? "—",
      units: ownedUnits,
      referenceLocation: activeLocation
        ? {
            id: String(activeLocation.id),
            name: String(activeLocation.name),
            latitude: Number(activeLocation.latitude),
            longitude: Number(activeLocation.longitude),
            allowedRadiusMeters: Number(activeLocation.allowed_radius_meters),
          }
        : null,
      currentEntryStatus: checkedInResidentIds.length > 0 ? "checked_in" : "checked_out",
      checkedInResidentIds,
      openCheckInAt: openLog?.check_in_at ?? null,
      lastDistanceLabel: formatDistanceKm(lastDistance),
      residents,
      vehicles: (vehicleRows ?? []) as PreviewHomeownerVehicleRow[],
      pets: (petRows ?? []) as PreviewHomeownerPetRow[],
      guestVisits: [],
      residentLogs,
      guestLogs,
    };
  }

  if (homeownerId === PREVIEW_HOMEOWNER_ID) {
    ensurePreviewHomeownerSeed();
  }

  const store = getPreviewStore();
  const homeowner = store.homeowners.find((h) => h.id === homeownerId);
  const ownedLinks = store.unitOwners.filter(
    (uo) => uo.homeowner_id === homeownerId && uo.is_current,
  );
  const ownedUnits = ownedLinks
    .map((link) => {
      const unit = store.units.find((u) => u.id === link.unit_id);
      if (!unit) return null;
      const b = store.buildings.find((bld) => bld.id === unit.building_id);
      return {
        unitId: unit.id,
        buildingNo: b?.building_no ?? "—",
        unitNo: unit.unit_no,
      };
    })
    .filter((u): u is NonNullable<typeof u> => u !== null);

  const residents = store.residents
    .filter((r) => r.homeowner_id === homeownerId)
    .map((r) => {
      const u = store.units.find((unit) => unit.id === r.unit_id);
      const b = u
        ? store.buildings.find((bld) => bld.id === u.building_id)
        : undefined;
      return {
        ...r,
        fullName: formatPersonFullName(r),
        buildingNo: b?.building_no ?? "—",
        unitNo: u?.unit_no ?? "—",
      };
    });

  const residentIds = new Set(residents.map((r) => r.id));
  const primaryResident = residents[0] ?? null;

  const residentLogs = store.residentLogs.filter((l) =>
    residentIds.has(l.resident_id),
  );
  const guestLogs = store.guestLogs.filter((l) =>
    residentIds.has(l.host_resident_id),
  );

  const guestVisits: GuestVisitListItem[] = store.guestVisits
    .filter((v) => residentIds.has(v.host_resident_id))
    .map((v) => {
      const g = store.guests.find((guest) => guest.id === v.guest_id);
      return {
        id: v.id,
        visitCode: v.visit_code,
        guestId: v.guest_id,
        guestCode: g?.guest_code ?? "—",
        guestName: g ? formatPersonFullName(g) : "Guest",
        guestMobile: g?.mobile_number ?? null,
        hostResidentId: v.host_resident_id,
        hostResidentName: v.snapshot_host_name,
        buildingNo: v.snapshot_building_no,
        unitNo: v.snapshot_unit_no,
        purposeOfVisit: v.purpose_of_visit,
        expectedVisitDate: v.expected_visit_date,
        validFrom: v.valid_from,
        validUntil: v.valid_until,
        visitStatus: v.visit_status,
      };
    })
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom));

  const openLogs = residentLogs.filter(
    (l) => l.entry_status === "checked_in" && l.check_out_at === null,
  );
  const checkedInResidentIds = Array.from(
    new Set(openLogs.map((l) => l.resident_id)),
  );
  const openLog = primaryResident
    ? openLogs.find((l) => l.resident_id === primaryResident.id)
    : openLogs[0];

  const activeLocation = store.locations.find((l) => l.status === "active");
  const latestLog = residentLogs[0];
  const lastDistance =
    latestLog?.entry_status === "checked_out"
      ? latestLog.check_out_distance_km
      : latestLog?.check_in_distance_km;

  const vehicles = store.homeownerVehicles.filter(
    (v) => v.homeowner_id === homeownerId,
  );
  const pets = store.homeownerPets.filter(
    (p) => p.homeowner_id === homeownerId,
  );

  return {
    homeownerId,
    homeownerName: homeowner ? formatPersonFullName(homeowner) : "Homeowner",
    primaryResidentId: primaryResident?.id ?? null,
    buildingNo: ownedUnits[0]?.buildingNo ?? primaryResident?.buildingNo ?? "—",
    unitNo: ownedUnits[0]?.unitNo ?? primaryResident?.unitNo ?? "—",
    units: ownedUnits,
    referenceLocation: activeLocation
      ? {
          id: activeLocation.id,
          name: activeLocation.name,
          latitude: activeLocation.latitude,
          longitude: activeLocation.longitude,
          allowedRadiusMeters: activeLocation.allowed_radius_meters,
        }
      : null,
    currentEntryStatus: checkedInResidentIds.length > 0 ? "checked_in" : "checked_out",
    checkedInResidentIds,
    openCheckInAt: openLog?.check_in_at ?? null,
    lastDistanceLabel: formatDistanceKm(lastDistance),
    residents,
    vehicles,
    pets,
    guestVisits,
    residentLogs,
    guestLogs,
  };
}

export async function processHomeownerSelfCheckInOut(params: {
  homeownerId: string;
  residentId?: string;
  action: "check_in" | "check_out";
  coordinates?: LocationReading | null;
  actorEmail: string;
}): Promise<{
  message: string;
  residentId: string;
  residentName: string;
  action: "check_in" | "check_out";
  distanceKm: number | null;
  formattedDistance: string;
  isFarAway: boolean;
  distanceSummary: string;
  locationAvailability: "available" | "unavailable";
  referenceLocationName: string;
  recordedAt: string;
}> {
  const { homeownerId, residentId, action, coordinates, actorEmail } = params;
  if (homeownerId === PREVIEW_HOMEOWNER_ID) {
    ensurePreviewHomeownerSeed();
  }

  // Block self-service check-in and check-out when location is turned off or unavailable
  if (
    !coordinates ||
    !Number.isFinite(coordinates.latitude) ||
    !Number.isFinite(coordinates.longitude)
  ) {
    throw new ServiceError(
      "Turn on location access to check in or check out. Ask a guard for assistance if your device cannot share its location.",
      400,
    );
  }

  if (!isPreviewModeActive()) {
    const supabase = await createServerSupabaseClient();
    const residentQuery = supabase
      .from("residents")
      .select("*")
      .eq("homeowner_id", homeownerId)
      .eq("status", "active");

    const [{ data: residentRows }, { data: locationRows }] = await Promise.all([
      residentId
        ? residentQuery.eq("id", residentId).limit(1)
        : residentQuery.order("created_at", { ascending: true }).limit(1),
      supabase
        .from("locations")
        .select("id, name, latitude, longitude, allowed_radius_meters")
        .eq("status", "active")
        .limit(1),
    ]);

    const primaryResident = (residentRows?.[0] as ResidentRow | undefined) ?? null;
    if (!primaryResident) {
      throw new ServiceError(
        residentId
          ? "Selected household member was not found under your account."
          : "Complete your resident information under My Household before checking in.",
        residentId ? 403 : 400,
      );
    }
    const targetResidentName = formatPersonFullName(primaryResident);

    const { data: unitRow } = await supabase
      .from("units")
      .select("unit_no, buildings(building_no)")
      .eq("id", primaryResident.unit_id)
      .maybeSingle();

    const bldgObj = Array.isArray(unitRow?.buildings)
      ? unitRow.buildings[0]
      : unitRow?.buildings;
    const buildingNo = String(bldgObj?.building_no ?? "—");
    const unitNo = String(unitRow?.unit_no ?? "—");

    const referenceLoc = locationRows?.[0]
      ? {
          id: String(locationRows[0].id),
          name: String(locationRows[0].name),
          latitude: Number(locationRows[0].latitude),
          longitude: Number(locationRows[0].longitude),
          allowed_radius_meters: Number(locationRows[0].allowed_radius_meters),
        }
      : null;

    const refName = referenceLoc?.name ?? "No reference location configured";
    const geo = evaluateReferenceDistance(
      coordinates,
      referenceLoc
        ? { latitude: referenceLoc.latitude, longitude: referenceLoc.longitude }
        : null,
    );

    const radiusKm = (referenceLoc?.allowed_radius_meters ?? 50) / 1000;
    const isFarAway =
      geo.distanceKm !== null && referenceLoc !== null && geo.distanceKm > radiusKm;
    const distanceSummary =
      geo.distanceKm !== null && referenceLoc !== null
        ? isFarAway
          ? `${geo.formattedDistance} far away from ${refName}`
          : `At ${refName} (${geo.formattedDistance})`
        : geo.formattedDistance;

    const now = new Date();
    const nowIso = now.toISOString();

    const { data: openLog } = await supabase
      .from("resident_logs")
      .select("id, check_in_at")
      .eq("resident_id", primaryResident.id)
      .eq("entry_status", "checked_in")
      .is("check_out_at", null)
      .maybeSingle();

    if (action === "check_in") {
      if (openLog) {
        throw new ServiceError("You have already checked in.", 409);
      }

      const { error: insertErr } = await supabase.from("resident_logs").insert({
        resident_id: primaryResident.id,
        unit_id: primaryResident.unit_id,
        snapshot_resident_code: primaryResident.resident_code,
        snapshot_resident_name: formatPersonFullName(primaryResident),
        snapshot_building_no: buildingNo,
        snapshot_unit_no: unitNo,
        check_in_at: nowIso,
        check_in_location_id: referenceLoc?.id ?? null,
        snapshot_check_in_location: refName,
        check_in_latitude: geo.latitude,
        check_in_longitude: geo.longitude,
        check_in_distance_km: geo.distanceKm,
        check_in_accuracy_meters: geo.accuracyMeters,
        check_in_location_availability: geo.availability,
        snapshot_reference_location: refName,
        entry_status: "checked_in",
        recording_method: "self_service",
        verification_method: "self_service",
        location_verification_status:
          geo.availability === "available" ? "verified" : "not_applicable",
      });

      if (insertErr) {
        throw new ServiceError(
          insertErr.code === "23505"
            ? "You have already checked in."
            : "Unable to record check-in. Try again.",
          insertErr.code === "23505" ? 409 : 500,
        );
      }

      return {
        message: isFarAway
          ? `Check-in successful. ${targetResidentName} is ${distanceSummary}.`
          : `Check-in successful. ${targetResidentName} has checked in.`,
        residentId: primaryResident.id,
        residentName: targetResidentName,
        action: "check_in",
        distanceKm: geo.distanceKm,
        formattedDistance: geo.formattedDistance,
        isFarAway,
        distanceSummary,
        locationAvailability: geo.availability,
        referenceLocationName: refName,
        recordedAt: nowIso,
      };
    }

    if (!openLog) {
      throw new ServiceError("You must check in first.", 409);
    }

    const durationMinutes = Math.max(
      0,
      Math.round(
        (now.getTime() - new Date(String(openLog.check_in_at)).getTime()) /
          60000,
      ),
    );

    const { error: updateErr } = await supabase
      .from("resident_logs")
      .update({
        check_out_at: nowIso,
        check_out_location_id: referenceLoc?.id ?? null,
        snapshot_check_out_location: refName,
        check_out_latitude: geo.latitude,
        check_out_longitude: geo.longitude,
        check_out_distance_km: geo.distanceKm,
        check_out_accuracy_meters: geo.accuracyMeters,
        check_out_location_availability: geo.availability,
        duration_minutes: durationMinutes,
        entry_status: "checked_out",
      })
      .eq("id", openLog.id)
      .eq("entry_status", "checked_in");

    if (updateErr) {
      throw new ServiceError("Unable to record check-out. Try again.", 500);
    }

    return {
      message: isFarAway
        ? `Check-out successful. ${targetResidentName} is ${distanceSummary}.`
        : `Check-out successful. ${targetResidentName} has checked out.`,
      residentId: primaryResident.id,
      residentName: targetResidentName,
      action: "check_out",
      distanceKm: geo.distanceKm,
      formattedDistance: geo.formattedDistance,
      isFarAway,
      distanceSummary,
      locationAvailability: geo.availability,
      referenceLocationName: refName,
      recordedAt: nowIso,
    };
  }

  const store = getPreviewStore();
  const primaryResident = residentId
    ? store.residents.find(
        (r) =>
          r.id === residentId &&
          r.homeowner_id === homeownerId &&
          r.status === "active",
      )
    : store.residents.find(
        (r) => r.homeowner_id === homeownerId && r.status === "active",
      );
  if (!primaryResident) {
    throw new ServiceError(
      residentId
        ? "Selected household member was not found under your account."
        : "Complete your resident information under My Household before checking in.",
      residentId ? 403 : 400,
    );
  }
  const previewTargetName = formatPersonFullName(primaryResident);

  const unit = store.units.find((u) => u.id === primaryResident.unit_id);
  const building = unit
    ? store.buildings.find((b) => b.id === unit.building_id)
    : undefined;
  const referenceLoc = store.locations.find((l) => l.status === "active") ?? null;
  const refName = referenceLoc?.name ?? "No reference location configured";

  // Non-restrictive Haversine distance monitoring: calculates km from set location
  const geo = evaluateReferenceDistance(
    coordinates,
    referenceLoc
      ? { latitude: referenceLoc.latitude, longitude: referenceLoc.longitude }
      : null,
  );

  const radiusKm = (referenceLoc?.allowed_radius_meters ?? 50) / 1000;
  const isFarAway =
    geo.distanceKm !== null && referenceLoc !== null && geo.distanceKm > radiusKm;
  const distanceSummary =
    geo.distanceKm !== null && referenceLoc !== null
      ? isFarAway
        ? `${geo.formattedDistance} far away from ${refName}`
        : `At ${refName} (${geo.formattedDistance})`
      : geo.formattedDistance;

  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = nowIso.slice(0, 10);

  const openLog = store.residentLogs.find(
    (l) =>
      l.resident_id === primaryResident.id &&
      l.entry_status === "checked_in" &&
      l.check_out_at === null,
  );

  if (action === "check_in") {
    if (openLog) {
      throw new ServiceError("You have already checked in.", 409);
    }

    store.residentLogs.unshift({
      id: crypto.randomUUID(),
      resident_id: primaryResident.id,
      unit_id: primaryResident.unit_id,
      snapshot_resident_code: primaryResident.resident_code,
      snapshot_resident_name: formatPersonFullName(primaryResident),
      snapshot_building_no: building?.building_no ?? "—",
      snapshot_unit_no: unit?.unit_no ?? "—",
      check_in_at: nowIso,
      check_in_location_id: referenceLoc?.id ?? null,
      snapshot_check_in_location: refName,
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
      snapshot_reference_location: refName,
      duration_minutes: null,
      entry_status: "checked_in",
      recording_method: "self_service",
      recorded_by_name: null,
      verification_method: "self_service",
      location_verification_status:
        geo.availability === "available" ? "verified" : "not_applicable",
      processed_by: actorEmail,
      manual_reason: null,
      correction_history: [],
      record_version: 1,
      exported_batch_id: null,
      created_at: nowIso,
      updated_at: nowIso,
    });

    let summary = store.dailySummaries.find((s) => s.summary_date === todayDate);
    if (!summary) {
      summary = {
        summary_date: todayDate,
        resident_check_in_count: 0,
        resident_check_out_count: 0,
        guest_check_in_count: 0,
        guest_check_out_count: 0,
      };
      store.dailySummaries.push(summary);
    }
    summary.resident_check_in_count += 1;

    return {
      message: isFarAway
        ? `Check-in successful. ${previewTargetName} is ${distanceSummary}.`
        : `Check-in successful. ${previewTargetName} has checked in.`,
      residentId: primaryResident.id,
      residentName: previewTargetName,
      action: "check_in",
      distanceKm: geo.distanceKm,
      formattedDistance: geo.formattedDistance,
      isFarAway,
      distanceSummary,
      locationAvailability: geo.availability,
      referenceLocationName: refName,
      recordedAt: nowIso,
    };
  }

  // Check-Out
  if (!openLog) {
    throw new ServiceError("You must check in first.", 409);
  }

  const durationMinutes = Math.max(
    0,
    Math.round(
      (now.getTime() - new Date(openLog.check_in_at).getTime()) / 60000,
    ),
  );
  openLog.check_out_at = nowIso;
  openLog.check_out_location_id = referenceLoc?.id ?? null;
  openLog.snapshot_check_out_location = refName;
  openLog.check_out_latitude = geo.latitude;
  openLog.check_out_longitude = geo.longitude;
  openLog.check_out_distance_km = geo.distanceKm;
  openLog.check_out_accuracy_meters = geo.accuracyMeters;
  openLog.check_out_location_availability = geo.availability;
  openLog.duration_minutes = durationMinutes;
  openLog.entry_status = "checked_out";
  openLog.updated_at = nowIso;

  let summary = store.dailySummaries.find((s) => s.summary_date === todayDate);
  if (!summary) {
    summary = {
      summary_date: todayDate,
      resident_check_in_count: 0,
      resident_check_out_count: 0,
      guest_check_in_count: 0,
      guest_check_out_count: 0,
    };
    store.dailySummaries.push(summary);
  }
  summary.resident_check_out_count += 1;

  return {
    message: isFarAway
      ? `Check-out successful. ${previewTargetName} is ${distanceSummary}.`
      : `Check-out successful. ${previewTargetName} has checked out.`,
    residentId: primaryResident.id,
    residentName: previewTargetName,
    action: "check_out",
    distanceKm: geo.distanceKm,
    formattedDistance: geo.formattedDistance,
    isFarAway,
    distanceSummary,
    locationAvailability: geo.availability,
    referenceLocationName: refName,
    recordedAt: nowIso,
  };
}

export async function createHomeownerHouseholdResident(params: {
  homeownerId: string;
  input: Omit<CreateResidentInput, "homeownerId">;
  actorEmail: string;
}): Promise<ResidentRow> {
  const { homeownerId, input, actorEmail } = params;

  // Strict ownership check: homeowner can only register residents under their own unit!
  await verifyHomeownerOwnsUnit(homeownerId, input.unitId);

  const result = await createResident(
    { ...input, homeownerId },
    actorEmail,
  );
  return result.resident;
}

export async function registerHomeownerGuestVisit(params: {
  homeownerId: string;
  input: RegisterGuestVisitInput;
  actorEmail: string;
}): Promise<{ visit: GuestVisitListItem }> {
  const { homeownerId, input, actorEmail } = params;
  const store = getPreviewStore();

  // Strict ownership check: host resident MUST belong to this homeowner!
  const resident = store.residents.find(
    (r) => r.id === input.hostResidentId && r.homeowner_id === homeownerId,
  );
  if (!resident) {
    throw new ServiceError(
      "Access not allowed. You cannot register guests under an unrelated property.",
      403,
    );
  }

  return registerGuestVisit(input, actorEmail);
}

export async function addHomeownerVehicle(params: {
  homeownerId: string;
  unitId: string | null;
  vehicleType: PreviewHomeownerVehicleRow["vehicle_type"];
  plateNumber: string;
  makeModel?: string;
  color?: string;
}): Promise<PreviewHomeownerVehicleRow> {
  const plate = params.plateNumber.trim().toUpperCase();
  const now = new Date().toISOString();

  if (params.unitId) {
    await verifyHomeownerOwnsUnit(params.homeownerId, params.unitId);
  }

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const dup = store.homeownerVehicles.some(
      (v) =>
        v.homeowner_id === params.homeownerId &&
        v.plate_number.toLowerCase() === plate.toLowerCase(),
    );
    if (dup) {
      throw new ServiceError("A vehicle with this plate number is already registered.", 409);
    }
    const row: PreviewHomeownerVehicleRow = {
      id: crypto.randomUUID(),
      homeowner_id: params.homeownerId,
      unit_id: params.unitId,
      vehicle_type: params.vehicleType,
      plate_number: plate,
      make_model: params.makeModel?.trim() || null,
      color: params.color?.trim() || null,
      created_at: now,
    };
    store.homeownerVehicles.unshift(row);
    return row;
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("homeowner_vehicles")
    .insert({
      homeowner_id: params.homeownerId,
      unit_id: params.unitId,
      vehicle_type: params.vehicleType,
      plate_number: plate,
      make_model: params.makeModel?.trim() || null,
      color: params.color?.trim() || null,
    })
    .select("*")
    .single<PreviewHomeownerVehicleRow>();

  if (error || !data) {
    throw new ServiceError(
      error?.code === "23505"
        ? "A vehicle with this plate number is already registered."
        : "Unable to save vehicle.",
      error?.code === "23505" ? 409 : 400,
    );
  }
  return data;
}

export async function removeHomeownerVehicle(params: {
  homeownerId: string;
  vehicleId: string;
}): Promise<void> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const idx = store.homeownerVehicles.findIndex(
      (v) => v.id === params.vehicleId && v.homeowner_id === params.homeownerId,
    );
    if (idx === -1) throw new ServiceError("Vehicle not found.", 404);
    store.homeownerVehicles.splice(idx, 1);
    return;
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("homeowner_vehicles")
    .delete()
    .eq("id", params.vehicleId)
    .eq("homeowner_id", params.homeownerId);
  if (error) throw new ServiceError("Unable to remove vehicle.", 400);
}

export async function addHomeownerPet(params: {
  homeownerId: string;
  unitId: string | null;
  petName: string;
  petType: PreviewHomeownerPetRow["pet_type"];
  breed?: string;
  color?: string;
  notes?: string;
}): Promise<PreviewHomeownerPetRow> {
  const now = new Date().toISOString();

  if (params.unitId) {
    await verifyHomeownerOwnsUnit(params.homeownerId, params.unitId);
  }

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const row: PreviewHomeownerPetRow = {
      id: crypto.randomUUID(),
      homeowner_id: params.homeownerId,
      unit_id: params.unitId,
      pet_name: params.petName.trim(),
      pet_type: params.petType,
      breed: params.breed?.trim() || null,
      color: params.color?.trim() || null,
      notes: params.notes?.trim() || null,
      created_at: now,
    };
    store.homeownerPets.unshift(row);
    return row;
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("homeowner_pets")
    .insert({
      homeowner_id: params.homeownerId,
      unit_id: params.unitId,
      pet_name: params.petName.trim(),
      pet_type: params.petType,
      breed: params.breed?.trim() || null,
      color: params.color?.trim() || null,
      notes: params.notes?.trim() || null,
    })
    .select("*")
    .single<PreviewHomeownerPetRow>();

  if (error || !data) {
    throw new ServiceError("Unable to save pet.", 400);
  }
  return data;
}

export async function removeHomeownerPet(params: {
  homeownerId: string;
  petId: string;
}): Promise<void> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const idx = store.homeownerPets.findIndex(
      (p) => p.id === params.petId && p.homeowner_id === params.homeownerId,
    );
    if (idx === -1) throw new ServiceError("Pet not found.", 404);
    store.homeownerPets.splice(idx, 1);
    return;
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("homeowner_pets")
    .delete()
    .eq("id", params.petId)
    .eq("homeowner_id", params.homeownerId);
  if (error) throw new ServiceError("Unable to remove pet.", 400);
}
