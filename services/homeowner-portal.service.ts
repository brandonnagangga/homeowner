import crypto from "node:crypto";
import { isSetupPreviewAllowed, PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewGuestLogRow,
  type PreviewGuestRow,
  type PreviewGuestVisitRow,
  type PreviewHomeownerPetRow,
  type PreviewHomeownerVehicleRow,
  type PreviewResidentLogRow,
} from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatDistanceKm, type LocationReading } from "@/lib/geo";
import { LOCATION_MESSAGES, PRESENCE_RADIUS_METERS } from "@/lib/geofence";
import { commitPresence, requirePresenceLocation } from "@/services/presence-location.service";
import {
  registerGuestVisit,
  type GuestVisitListItem,
} from "@/services/guest.service";
import {
  formatPersonFullName,
  ServiceError,
} from "@/services/property.service";
import { createResident } from "@/services/resident.service";
import type { ResidentRow, TransportMode } from "@/types/database";
import { accompanyingGuestsSchema, type AccompanyingGuest, type RegisterGuestVisitInput } from "@/validations/guest";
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
      allowed_radius_meters: PRESENCE_RADIUS_METERS,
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
        .order("created_at").order("id")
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
            allowedRadiusMeters: PRESENCE_RADIUS_METERS,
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
          allowedRadiusMeters: PRESENCE_RADIUS_METERS,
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

function preparePreviewAccompanyingGuests(
  store: ReturnType<typeof getPreviewStore>,
  host: ResidentRow,
  guests: AccompanyingGuest[],
  { now, geo, locationId, locationName, deviceId, actorEmail, actorName }: {
    now: Date;
    geo: ReturnType<typeof requirePresenceLocation>;
    locationId: string | null;
    locationName: string;
    deviceId: string | null;
    actorEmail: string;
    actorName: string | null;
  },
) {
  const unit = store.units.find((row) => row.id === host.unit_id);
  const building = store.buildings.find((row) => row.id === unit?.building_id);
  if (!unit || !building) throw new ServiceError("Host resident unit not found.", 400);

  const nowIso = now.toISOString();
  const validUntil = new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString();
  const visitDate = now.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const hostName = formatPersonFullName(host);
  const seenGuests = new Set<string>();
  const openGuestIds = new Set(store.guestLogs.filter((log) =>
    log.entry_status === "checked_in" && log.check_out_at === null,
  ).map((log) => log.guest_id));

  return guests.map(({ firstName, lastName, mobileNumber }) => {
    const name = `${firstName} ${lastName}`.trim().toLowerCase();
    const phone = mobileNumber || null;
    const key = `${name}:${phone ?? ""}`;
    const matches = store.guests.filter((guest) =>
      `${guest.first_name} ${guest.last_name}`.trim().toLowerCase() === name && guest.mobile_number === phone,
    );
    if (seenGuests.has(key) || matches.some((guest) => openGuestIds.has(guest.id))) {
      throw new ServiceError("This guest is already checked in.", 409);
    }
    seenGuests.add(key);

    const existingGuest = matches[0];
    const guest: PreviewGuestRow = existingGuest ?? {
      id: crypto.randomUUID(),
      guest_code: `GST-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
      first_name: firstName,
      last_name: lastName,
      mobile_number: phone,
      middle_name: null,
      suffix: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const visit: PreviewGuestVisitRow = {
      id: crypto.randomUUID(),
      visit_code: `VIS-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
      guest_id: guest.id,
      host_resident_id: host.id,
      unit_id: unit.id,
      snapshot_host_name: hostName,
      snapshot_building_no: building.building_no,
      snapshot_unit_no: unit.unit_no,
      purpose_of_visit: "Personal Visit",
      purpose_notes: null,
      expected_visit_date: visitDate,
      valid_from: nowIso,
      valid_until: validUntil,
      visit_status: "checked_in",
      created_at: nowIso,
      updated_at: nowIso,
    };
    const log: PreviewGuestLogRow = {
      id: crypto.randomUUID(),
      guest_visit_id: visit.id,
      guest_id: guest.id,
      host_resident_id: host.id,
      snapshot_guest_code: guest.guest_code,
      snapshot_guest_name: formatPersonFullName(guest),
      snapshot_host_resident_code: host.resident_code,
      snapshot_host_resident_name: hostName,
      snapshot_building_no: visit.snapshot_building_no,
      snapshot_unit_no: visit.snapshot_unit_no,
      snapshot_purpose_of_visit: visit.purpose_of_visit,
      check_in_at: nowIso,
      check_in_location_id: locationId,
      snapshot_check_in_location: locationName,
      check_in_latitude: null,
      check_in_longitude: null,
      check_in_distance_km: geo.distanceKm,
      check_in_accuracy_meters: geo.accuracyMeters,
      check_in_location_availability: geo.availability,
      check_in_device_id: deviceId,
      snapshot_reference_location: locationName,
      check_out_at: null,
      check_out_location_id: null,
      snapshot_check_out_location: null,
      check_out_latitude: null,
      check_out_longitude: null,
      check_out_distance_km: null,
      check_out_accuracy_meters: null,
      check_out_location_availability: null,
      duration_minutes: null,
      entry_status: "checked_in",
      recording_method: "self_service",
      recorded_by_name: actorName,
      verification_method: "self_service",
      location_verification_status: "verified",
      processed_by: actorEmail,
      manual_reason: null,
      correction_history: [],
      record_version: 1,
      exported_batch_id: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    return { newGuest: existingGuest ? null : guest, visit, log };
  });
}

export async function processHomeownerSelfCheckInOut(params: {
  homeownerId: string;
  residentId?: string;
  residentIds?: string[];
  petIds?: string[];
  guests?: AccompanyingGuest[];
  transportMode?: TransportMode;
  transportOther?: string;
  vehicleId?: string | null;
  action: "check_in" | "check_out";
  coordinates?: LocationReading | null;
  actorEmail: string;
  actorName?: string;
  actorId?: string;
  deviceId?: string;
}): Promise<{
  message: string;
  residentId: string;
  residentIds: string[];
  residentName: string;
  residentNames: string[];
  groupId: string;
  action: "check_in" | "check_out";
  distanceKm: number | null;
  formattedDistance: string;
  isFarAway: boolean;
  distanceSummary: string;
  locationAvailability: "available" | "unavailable";
  referenceLocationName: string;
  recordedAt: string;
}> {
  const {
    homeownerId,
    residentId,
    residentIds,
    petIds = [],
    guests = [],
    transportMode,
    transportOther,
    vehicleId,
    action,
    coordinates,
    actorEmail,
  } = params;
  if (guests.length > 0 && (action !== "check_in" || !accompanyingGuestsSchema.safeParse(guests).success)) {
    throw new ServiceError("Enter valid accompanying guest details for check-in.", 400);
  }
  if (homeownerId === PREVIEW_HOMEOWNER_ID) {
    ensurePreviewHomeownerSeed();
  }

  const requestedResidentIds = Array.from(
    new Set(
      residentIds && residentIds.length > 0
        ? residentIds
        : residentId
          ? [residentId]
          : [],
    ),
  );
  const requestedPetIds = Array.from(new Set(petIds));
  const normalizedTransportMode: TransportMode | null = transportMode ?? null;
  const normalizedTransportOther =
    normalizedTransportMode === "other" ? transportOther?.trim() || null : null;

  if (normalizedTransportMode === "registered_vehicle" && !vehicleId) {
    throw new ServiceError("Select a registered vehicle.", 400);
  }
  if (normalizedTransportMode === "other" && !normalizedTransportOther) {
    throw new ServiceError("Specify the mode of transport.", 400);
  }

  const groupId = crypto.randomUUID();
  const now = new Date();
  const nowIso = now.toISOString();
  const guestMessage = guests.length > 0
    ? ` ${guests.length} ${guests.length === 1 ? "guest checked in" : "guests checked in"} with you.`
    : "";

  if (!isPreviewModeActive()) {
    const supabase = await createServerSupabaseClient();
    const [
      { data: allResidentRows },
      { data: locationRows },
      { data: petRows },
      { data: vehicleRows },
    ] = await Promise.all([
      supabase
        .from("residents")
        .select("*")
        .eq("homeowner_id", homeownerId)
        .eq("status", "active")
        .order("created_at", { ascending: true }),
      supabase
        .from("locations")
        .select("id, name, latitude, longitude, allowed_radius_meters")
        .eq("status", "active")
        .order("created_at").order("id")
        .limit(1),
      requestedPetIds.length > 0
        ? supabase
            .from("homeowner_pets")
            .select("id, pet_name, pet_type")
            .eq("homeowner_id", homeownerId)
            .in("id", requestedPetIds)
        : Promise.resolve({ data: [] as Array<{ id: string; pet_name: string; pet_type: string }> }),
      normalizedTransportMode === "registered_vehicle" && vehicleId
        ? supabase
            .from("homeowner_vehicles")
            .select("id, vehicle_type, make_model, plate_number")
            .eq("homeowner_id", homeownerId)
            .eq("id", vehicleId)
            .limit(1)
        : Promise.resolve({
            data: [] as Array<{
              id: string;
              vehicle_type: string;
              make_model: string | null;
              plate_number: string;
            }>,
          }),
    ]);

    const activeResidents = (allResidentRows ?? []) as ResidentRow[];
    let targetResidents: ResidentRow[];
    if (requestedResidentIds.length > 0) {
      const residentMap = new Map(activeResidents.map((r) => [r.id, r]));
      const missing = requestedResidentIds.filter((id) => !residentMap.has(id));
      if (missing.length > 0) {
        throw new ServiceError(
          "One or more selected household members were not found under your account.",
          403,
        );
      }
      targetResidents = requestedResidentIds.map((id) => residentMap.get(id)!);
    } else {
      const fallback = activeResidents[0];
      if (!fallback) {
        throw new ServiceError(
          "Complete your resident information under My Household before checking in.",
          400,
        );
      }
      targetResidents = [fallback];
    }

    const selectedPets = (petRows ?? []) as Array<{
      id: string;
      pet_name: string;
      pet_type: string;
    }>;
    if (selectedPets.length !== requestedPetIds.length) {
      throw new ServiceError(
        "One or more selected pets were not found under your account.",
        403,
      );
    }

    let snapshotVehicleId: string | null = null;
    let snapshotVehicleName: string | null = null;
    let snapshotVehicleType: string | null = null;
    let snapshotVehiclePlate: string | null = null;
    if (normalizedTransportMode === "registered_vehicle") {
      const vehicle = (vehicleRows?.[0] ?? null) as {
        id: string;
        vehicle_type: string;
        make_model: string | null;
        plate_number: string;
      } | null;
      if (!vehicle) {
        throw new ServiceError(
          "Selected vehicle was not found under your account.",
          403,
        );
      }
      snapshotVehicleId = vehicle.id;
      snapshotVehicleName = vehicle.make_model?.trim() || vehicle.vehicle_type;
      snapshotVehicleType = vehicle.vehicle_type;
      snapshotVehiclePlate = vehicle.plate_number;
    }

    const unitIds = Array.from(new Set(targetResidents.map((r) => r.unit_id)));
    const { data: unitRows } = await supabase
      .from("units")
      .select("id, unit_no, buildings(building_no)")
      .in("id", unitIds);
    const unitInfoMap = new Map<string, { buildingNo: string; unitNo: string }>();
    for (const u of unitRows ?? []) {
      const bldgObj = Array.isArray(u.buildings) ? u.buildings[0] : u.buildings;
      unitInfoMap.set(String(u.id), {
        buildingNo: String(bldgObj?.building_no ?? "—"),
        unitNo: String(u.unit_no ?? "—"),
      });
    }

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
    const geo = requirePresenceLocation(coordinates, referenceLoc, new Date());
    const isFarAway = false;
    const distanceSummary = LOCATION_MESSAGES.within;

    const targetIds = targetResidents.map((r) => r.id);
    const { data: openLogs } = await supabase
      .from("resident_logs")
      .select("id, resident_id, check_in_at")
      .in("resident_id", targetIds)
      .eq("entry_status", "checked_in")
      .is("check_out_at", null);

    const openLogByResident = new Map(
      (openLogs ?? []).map((l) => [String(l.resident_id), l]),
    );

    const targetNames = targetResidents.map((r) => formatPersonFullName(r));
    const displayNames =
      targetNames.length === 1
        ? targetNames[0]
        : `${targetNames.length} residents`;

    if (action === "check_in") {
      const alreadyIn = targetResidents.filter((r) =>
        openLogByResident.has(r.id),
      );
      if (alreadyIn.length > 0) {
        const names = alreadyIn.map((r) => formatPersonFullName(r)).join(", ");
        throw new ServiceError(
          alreadyIn.length === 1
            ? `${names} is already checked in.`
            : `${names} are already checked in.`,
          409,
        );
      }

      const rowsToInsert = targetResidents.map((resident) => {
        const uInfo = unitInfoMap.get(resident.unit_id) ?? {
          buildingNo: "—",
          unitNo: "—",
        };
        return {
          id: crypto.randomUUID(),
          resident_id: resident.id,
          unit_id: resident.unit_id,
          snapshot_resident_code: resident.resident_code,
          snapshot_resident_name: formatPersonFullName(resident),
          snapshot_building_no: uInfo.buildingNo,
          snapshot_unit_no: uInfo.unitNo,
          check_in_at: nowIso,
          check_in_location_id: referenceLoc?.id ?? null,
          snapshot_check_in_location: refName,
          check_in_latitude: geo.latitude,
          check_in_longitude: geo.longitude,
          check_in_distance_km: geo.distanceKm,
          check_in_accuracy_meters: geo.accuracyMeters,
          check_in_location_availability: geo.availability,
          snapshot_reference_location: refName,
          check_in_group_id: groupId,
          check_in_transport_mode: normalizedTransportMode,
          check_in_transport_other: normalizedTransportOther,
          check_in_vehicle_id: snapshotVehicleId,
          snapshot_check_in_vehicle_name: snapshotVehicleName,
          snapshot_check_in_vehicle_type: snapshotVehicleType,
          snapshot_check_in_plate_number: snapshotVehiclePlate,
          entry_status: "checked_in",
          recording_method: "self_service",
          verification_method: "self_service",
          location_verification_status:
            geo.availability === "available" ? "verified" : "not_applicable",
        };
      });

      await commitPresence(
        params.actorId,
        guests.length > 0 ? "resident_in_with_guests" : "resident_in",
        geo,
        referenceLoc?.id,
        params.deviceId,
        {
          rows: rowsToInsert,
          pets: selectedPets.map(pet => ({ id: pet.id, name: pet.pet_name, type: pet.pet_type })),
          guests,
        },
      );

      return {
        message: isFarAway
          ? `Check-in successful. ${displayNames} (${distanceSummary}).`
          : `Check-in successful for ${displayNames}.${guestMessage}`,
        residentId: targetResidents[0].id,
        residentIds: targetIds,
        residentName: targetNames[0],
        residentNames: targetNames,
        groupId,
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
    const notCheckedIn = targetResidents.filter(
      (r) => !openLogByResident.has(r.id),
    );
    if (notCheckedIn.length > 0) {
      const names = notCheckedIn.map((r) => formatPersonFullName(r)).join(", ");
      throw new ServiceError(
        notCheckedIn.length === 1
          ? `${names} is not currently checked in.`
          : `${names} are not currently checked in.`,
        409,
      );
    }

    const rows = targetResidents.map(resident => {
      const openLog = openLogByResident.get(String(resident.id))!;
      const durationMinutes = Math.max(0, Math.round((now.getTime() - new Date(String(openLog.check_in_at)).getTime()) / 60000));
      return {
        id: String(openLog.id), resident_id: String(resident.id),
        check_out_at: nowIso,
        check_out_location_id: referenceLoc?.id ?? null,
        snapshot_check_out_location: refName,
        check_out_latitude: geo.latitude,
        check_out_longitude: geo.longitude,
        check_out_distance_km: geo.distanceKm,
        check_out_accuracy_meters: geo.accuracyMeters,
        check_out_location_availability: geo.availability,
        check_out_group_id: groupId,
        check_out_transport_mode: normalizedTransportMode,
        check_out_transport_other: normalizedTransportOther,
        check_out_vehicle_id: snapshotVehicleId,
        snapshot_check_out_vehicle_name: snapshotVehicleName,
        snapshot_check_out_vehicle_type: snapshotVehicleType,
        snapshot_check_out_plate_number: snapshotVehiclePlate,
        duration_minutes: durationMinutes,
        entry_status: "checked_out",
      };
    });
    await commitPresence(params.actorId, "resident_out", geo, referenceLoc?.id, params.deviceId, { rows, pets: selectedPets.map(pet => ({ id: pet.id, name: pet.pet_name, type: pet.pet_type })) });

    return {
      message: isFarAway
        ? `Check-out successful. ${displayNames} (${distanceSummary}).`
        : `Check-out successful for ${displayNames}.`,
      residentId: targetResidents[0].id,
      residentIds: targetIds,
      residentName: targetNames[0],
      residentNames: targetNames,
      groupId,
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

  // Preview mode
  const store = getPreviewStore();
  const activeResidents = store.residents.filter(
    (r) => r.homeowner_id === homeownerId && r.status === "active",
  );
  let targetResidents: ResidentRow[];
  if (requestedResidentIds.length > 0) {
    const residentMap = new Map(activeResidents.map((r) => [r.id, r]));
    const missing = requestedResidentIds.filter((id) => !residentMap.has(id));
    if (missing.length > 0) {
      throw new ServiceError(
        "One or more selected household members were not found under your account.",
        403,
      );
    }
    targetResidents = requestedResidentIds.map((id) => residentMap.get(id)!);
  } else {
    const fallback = activeResidents[0];
    if (!fallback) {
      throw new ServiceError(
        "Complete your resident information under My Household before checking in.",
        400,
      );
    }
    targetResidents = [fallback];
  }

  const selectedPets = requestedPetIds.map((petId) => {
    const pet = store.homeownerPets.find(
      (p) => p.id === petId && p.homeowner_id === homeownerId,
    );
    if (!pet) {
      throw new ServiceError(
        "One or more selected pets were not found under your account.",
        403,
      );
    }
    return pet;
  });

  let snapshotVehicleId: string | null = null;
  let snapshotVehicleName: string | null = null;
  let snapshotVehicleType: string | null = null;
  let snapshotVehiclePlate: string | null = null;
  if (normalizedTransportMode === "registered_vehicle") {
    const vehicle = store.homeownerVehicles.find(
      (v) => v.id === vehicleId && v.homeowner_id === homeownerId,
    );
    if (!vehicle) {
      throw new ServiceError(
        "Selected vehicle was not found under your account.",
        403,
      );
    }
    snapshotVehicleId = vehicle.id;
    snapshotVehicleName = vehicle.make_model?.trim() || vehicle.vehicle_type;
    snapshotVehicleType = vehicle.vehicle_type;
    snapshotVehiclePlate = vehicle.plate_number;
  }

  const referenceLoc = store.locations.find((l) => l.status === "active") ?? null;
  const refName = referenceLoc?.name ?? "No reference location configured";

  const geo = requirePresenceLocation(coordinates, referenceLoc, new Date());
  const isFarAway = false;
  const distanceSummary = LOCATION_MESSAGES.within;

  const todayDate = nowIso.slice(0, 10);
  const targetIds = targetResidents.map((r) => r.id);
  const targetNames = targetResidents.map((r) => formatPersonFullName(r));
  const displayNames =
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
      .filter((entry): entry is readonly [string, PreviewResidentLogRow] =>
        Boolean(entry),
      ),
  );

  if (action === "check_in") {
    const alreadyIn = targetResidents.filter((r) => openLogByResident.has(r.id));
    if (alreadyIn.length > 0) {
      const names = alreadyIn.map((r) => formatPersonFullName(r)).join(", ");
      throw new ServiceError(
        alreadyIn.length === 1
          ? `${names} is already checked in.`
          : `${names} are already checked in.`,
        409,
      );
    }

    const accompanying = guests.length > 0
      ? preparePreviewAccompanyingGuests(store, targetResidents[0], guests, {
          now, geo, locationId: referenceLoc?.id ?? null, locationName: refName,
          deviceId: params.deviceId ?? null, actorEmail, actorName: params.actorName ?? null,
        })
      : [];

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
        check_in_location_id: referenceLoc?.id ?? null,
        snapshot_check_in_location: refName,
        check_in_latitude: geo.latitude,
        check_in_longitude: geo.longitude,
        check_in_distance_km: geo.distanceKm,
        check_in_accuracy_meters: geo.accuracyMeters,
        check_in_location_availability: geo.availability,
        check_in_device_id: params.deviceId ?? null,
        check_out_at: null,
        check_out_location_id: null,
        snapshot_check_out_location: null,
        check_out_latitude: null,
        check_out_longitude: null,
        check_out_distance_km: null,
        check_out_accuracy_meters: null,
        check_out_location_availability: null,
        snapshot_reference_location: refName,
        check_in_group_id: groupId,
        check_out_group_id: null,
        check_in_transport_mode: normalizedTransportMode,
        check_in_transport_other: normalizedTransportOther,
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
    }

    for (const { newGuest, visit, log } of accompanying) {
      if (newGuest) store.guests.unshift(newGuest);
      store.guestVisits.unshift(visit);
      store.guestLogs.unshift(log);
    }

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
    summary.resident_check_in_count += targetResidents.length;
    summary.guest_check_in_count += accompanying.length;

    return {
      message: isFarAway
        ? `Check-in successful. ${displayNames} (${distanceSummary}).`
        : `Check-in successful for ${displayNames}.${guestMessage}`,
      residentId: targetResidents[0].id,
      residentIds: targetIds,
      residentName: targetNames[0],
      residentNames: targetNames,
      groupId,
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
  const notCheckedIn = targetResidents.filter(
    (r) => !openLogByResident.has(r.id),
  );
  if (notCheckedIn.length > 0) {
    const names = notCheckedIn.map((r) => formatPersonFullName(r)).join(", ");
    throw new ServiceError(
      notCheckedIn.length === 1
        ? `${names} is not currently checked in.`
        : `${names} are not currently checked in.`,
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
    openLog.check_out_device_id = params.deviceId ?? null;
    openLog.check_out_recording_method = "self_service";
    openLog.check_out_recorded_by_name = params.actorEmail;
    openLog.check_out_location_id = referenceLoc?.id ?? null;
    openLog.snapshot_check_out_location = refName;
    openLog.check_out_latitude = geo.latitude;
    openLog.check_out_longitude = geo.longitude;
    openLog.check_out_distance_km = geo.distanceKm;
    openLog.check_out_accuracy_meters = geo.accuracyMeters;
    openLog.check_out_location_availability = geo.availability;
    openLog.check_out_group_id = groupId;
    openLog.check_out_transport_mode = normalizedTransportMode;
    openLog.check_out_transport_other = normalizedTransportOther;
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
  }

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
  summary.resident_check_out_count += targetResidents.length;

  return {
    message: isFarAway
      ? `Check-out successful. ${displayNames} (${distanceSummary}).`
      : `Check-out successful for ${displayNames}.`,
    residentId: targetResidents[0].id,
    residentIds: targetIds,
    residentName: targetNames[0],
    residentNames: targetNames,
    groupId,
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
