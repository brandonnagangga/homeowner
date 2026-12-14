import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { RecordStatus } from "@/types";
import type { BuildingRow, HomeownerRow, UnitRow } from "@/types/database";
import type {
  AssignUnitOwnerInput,
  CreateBuildingInput,
  CreateHomeownerInput,
  CreateUnitInput,
  UpdateBuildingInput,
  UpdateHomeownerInput,
  UpdateUnitInput,
} from "@/validations/property";

export class ServiceError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ServiceError";
    this.statusCode = statusCode;
  }
}

export interface UnitListItem extends UnitRow {
  buildingNo: string;
  buildingName: string | null;
  currentHomeowner: {
    id: string;
    homeownerCode: string;
    fullName: string;
  } | null;
  residentCount: number;
}

export interface HomeownerListItem extends HomeownerRow {
  fullName: string;
  units: Array<{
    unitId: string;
    unitCode: string;
    unitNo: string;
    buildingNo: string;
  }>;
}

export interface UnitDetailView {
  unit: UnitRow;
  building: BuildingRow;
  currentOwner: {
    homeownerId: string;
    homeownerCode: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    suffix: string | null;
    fullName: string;
    mobileNumber: string | null;
    email: string | null;
    ownershipStartDate: string;
  } | null;
  ownershipHistory: Array<{
    id: string;
    homeownerId: string;
    fullName: string;
    ownershipStartDate: string;
    ownershipEndDate: string | null;
    isCurrent: boolean;
  }>;
  residents: Array<{
    id: string;
    residentCode: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    suffix: string | null;
    fullName: string;
    relationshipToOwner: string;
    mobileNumber: string | null;
    email: string | null;
    companyName: string | null;
    position: string | null;
    workAddress: string | null;
    status: RecordStatus;
  }>;
  vehicles: Array<{
    id: string;
    homeownerId: string;
    vehicleType: "Car" | "Motorcycle" | "SUV / Van" | "Bicycle / E-Bike" | "Other";
    plateNumber: string;
    makeModel: string | null;
    color: string | null;
  }>;
  pets: Array<{
    id: string;
    homeownerId: string;
    petName: string;
    petType: "Dog" | "Cat" | "Bird" | "Other";
    breed: string | null;
    color: string | null;
    notes: string | null;
  }>;
  guestHistory: Array<{
    id: string;
    visitCode: string;
    guestName: string;
    hostName: string;
    purposeOfVisit: string;
    expectedVisitDate: string;
    visitStatus: string;
  }>;
  entryExitHistory: Array<{
    id: string;
    personType: "Resident" | "Guest";
    personName: string;
    checkInAt: string;
    checkOutAt: string | null;
    entryStatus: string;
  }>;
}

export function formatPersonFullName(person: {
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  suffix?: string | null;
}): string {
  return [person.first_name, person.middle_name, person.last_name, person.suffix]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

function makeCode(prefix: string, seq?: number): string {
  if (typeof seq === "number") {
    return `${prefix}-${String(seq).padStart(4, "0")}`;
  }
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${suffix}`;
}

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

export async function listBuildings(filters?: {
  search?: string;
  status?: string;
}): Promise<BuildingRow[]> {
  const search = filters?.search?.trim().toLowerCase() ?? "";
  const status = filters?.status?.trim() ?? "";

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    return store.buildings
      .filter((b) => {
        if (status && status !== "all" && b.status !== status) return false;
        if (search) {
          const hay = `${b.building_code} ${b.building_no} ${b.building_name ?? ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => a.building_no.localeCompare(b.building_no));
  }

  const supabase = await createServerSupabaseClient();
  let query = supabase.from("buildings").select("*").order("building_no");
  if (status && status !== "all") {
    query = query.eq("status", status);
  }
  if (search) {
    const safeSearch = search.replace(/[,().%\\]/g, "").trim();
    if (safeSearch) {
      query = query.or(
        `building_no.ilike.%${safeSearch}%,building_name.ilike.%${safeSearch}%,building_code.ilike.%${safeSearch}%`,
      );
    }
  }

  const { data, error } = await query;
  if (error) {
    throw new ServiceError("Unable to load buildings.", 500);
  }
  return (data ?? []) as BuildingRow[];
}

export async function createBuilding(
  input: CreateBuildingInput,
): Promise<BuildingRow> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const duplicate = store.buildings.some(
      (b) => b.building_no.toLowerCase() === input.buildingNo.toLowerCase(),
    );
    if (duplicate) {
      throw new ServiceError("Building number already exists.", 409);
    }

    store.sequences.building += 1;
    const now = new Date().toISOString();
    const row: BuildingRow = {
      id: crypto.randomUUID(),
      building_code: makeCode("BLDG", store.sequences.building),
      building_no: input.buildingNo,
      building_name: input.buildingName || null,
      description: input.description || null,
      status: "active",
      created_at: now,
      updated_at: now,
    };
    store.buildings.push(row);
    return row;
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("buildings")
    .insert({
      building_code: makeCode("BLDG"),
      building_no: input.buildingNo,
      building_name: input.buildingName || null,
      description: input.description || null,
      status: "active",
    })
    .select("*")
    .single<BuildingRow>();

  if (error) {
    if (error.code === "23505") {
      throw new ServiceError("Building number already exists.", 409);
    }
    throw new ServiceError("Unable to create building.", 500);
  }

  return data;
}

export async function updateBuilding(
  id: string,
  input: UpdateBuildingInput,
): Promise<BuildingRow> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const target = store.buildings.find((b) => b.id === id);
    if (!target) {
      throw new ServiceError("Building not found.", 404);
    }

    if (
      input.buildingNo &&
      store.buildings.some(
        (b) =>
          b.id !== id &&
          b.building_no.toLowerCase() === input.buildingNo!.toLowerCase(),
      )
    ) {
      throw new ServiceError("Building number already exists.", 409);
    }

    if (input.buildingNo !== undefined) target.building_no = input.buildingNo;
    if (input.buildingName !== undefined) {
      target.building_name = input.buildingName || null;
    }
    if (input.description !== undefined) {
      target.description = input.description || null;
    }
    if (input.status !== undefined) target.status = input.status;
    target.updated_at = new Date().toISOString();
    return { ...target };
  }

  const supabase = await createServerSupabaseClient();
  const updatePayload: Record<string, unknown> = {};
  if (input.buildingNo !== undefined) updatePayload.building_no = input.buildingNo;
  if (input.buildingName !== undefined) {
    updatePayload.building_name = input.buildingName || null;
  }
  if (input.description !== undefined) {
    updatePayload.description = input.description || null;
  }
  if (input.status !== undefined) updatePayload.status = input.status;

  const { data, error } = await supabase
    .from("buildings")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .maybeSingle<BuildingRow>();

  if (error) {
    if (error.code === "23505") {
      throw new ServiceError("Building number already exists.", 409);
    }
    throw new ServiceError("Unable to update building.", 500);
  }
  if (!data) {
    throw new ServiceError("Building not found.", 404);
  }
  return data;
}

export async function listUnits(filters?: {
  search?: string;
  buildingId?: string;
  status?: string;
}): Promise<UnitListItem[]> {
  const search = filters?.search?.trim().toLowerCase() ?? "";
  const buildingId = filters?.buildingId?.trim() ?? "";
  const status = filters?.status?.trim() ?? "";

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    return store.units
      .filter((u) => {
        if (buildingId && buildingId !== "all" && u.building_id !== buildingId) {
          return false;
        }
        if (status && status !== "all" && u.status !== status) return false;
        return true;
      })
      .map((u) => {
        const building = store.buildings.find((b) => b.id === u.building_id);
        const currentLink = store.unitOwners.find(
          (uo) => uo.unit_id === u.id && uo.is_current,
        );
        const homeowner = currentLink
          ? store.homeowners.find((h) => h.id === currentLink.homeowner_id)
          : undefined;

        return {
          ...u,
          buildingNo: building?.building_no ?? "Unknown",
          buildingName: building?.building_name ?? null,
          currentHomeowner: homeowner
            ? {
                id: homeowner.id,
                homeownerCode: homeowner.homeowner_code,
                fullName: formatPersonFullName(homeowner),
              }
            : null,
          residentCount: 0,
        };
      })
      .filter((item) => {
        if (!search) return true;
        const hay = `${item.unit_code} ${item.unit_no} ${item.buildingNo} ${item.currentHomeowner?.fullName ?? ""}`.toLowerCase();
        return hay.includes(search);
      })
      .sort((a, b) =>
        `${a.buildingNo}-${a.unit_no}`.localeCompare(`${b.buildingNo}-${b.unit_no}`),
      );
  }

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("units")
    .select(
      `
      *,
      buildings:building_id (building_no, building_name),
      unit_owners (
        is_current,
        homeowners:homeowner_id (id, homeowner_code, first_name, middle_name, last_name, suffix)
      ),
      residents (id)
    `,
    )
    .order("unit_no");

  if (buildingId && buildingId !== "all") {
    query = query.eq("building_id", buildingId);
  }
  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    throw new ServiceError("Unable to load units.", 500);
  }

  type RawUnit = UnitRow & {
    buildings: { building_no: string; building_name: string | null } | null;
    unit_owners: Array<{
      is_current: boolean;
      homeowners: {
        id: string;
        homeowner_code: string;
        first_name: string;
        middle_name: string | null;
        last_name: string;
        suffix: string | null;
      } | null;
    }>;
    residents: Array<{ id: string }>;
  };

  return ((data ?? []) as unknown as RawUnit[])
    .map((u) => {
      const currentLink = u.unit_owners?.find((uo) => uo.is_current && uo.homeowners);
      return {
        id: u.id,
        unit_code: u.unit_code,
        building_id: u.building_id,
        unit_no: u.unit_no,
        status: u.status,
        created_at: u.created_at,
        updated_at: u.updated_at,
        buildingNo: u.buildings?.building_no ?? "Unknown",
        buildingName: u.buildings?.building_name ?? null,
        currentHomeowner: currentLink?.homeowners
          ? {
              id: currentLink.homeowners.id,
              homeownerCode: currentLink.homeowners.homeowner_code,
              fullName: formatPersonFullName(currentLink.homeowners),
            }
          : null,
        residentCount: u.residents?.length ?? 0,
      };
    })
    .filter((item) => {
      if (!search) return true;
      const hay = `${item.unit_code} ${item.unit_no} ${item.buildingNo} ${item.currentHomeowner?.fullName ?? ""}`.toLowerCase();
      return hay.includes(search);
    });
}

export async function createUnit(input: CreateUnitInput): Promise<UnitRow> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const building = store.buildings.find((b) => b.id === input.buildingId);
    if (!building) {
      throw new ServiceError("Selected building does not exist.", 404);
    }

    const duplicate = store.units.some(
      (u) =>
        u.building_id === input.buildingId &&
        u.unit_no.toLowerCase() === input.unitNo.toLowerCase(),
    );
    if (duplicate) {
      throw new ServiceError(
        "Unit number already exists in this building.",
        409,
      );
    }

    store.sequences.unit += 1;
    const now = new Date().toISOString();
    const row: UnitRow = {
      id: crypto.randomUUID(),
      unit_code: makeCode("UNIT", store.sequences.unit),
      building_id: input.buildingId,
      unit_no: input.unitNo,
      status: "active",
      created_at: now,
      updated_at: now,
    };
    store.units.push(row);
    return row;
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("units")
    .insert({
      unit_code: makeCode("UNIT"),
      building_id: input.buildingId,
      unit_no: input.unitNo,
      status: "active",
    })
    .select("*")
    .single<UnitRow>();

  if (error) {
    if (error.code === "23505") {
      throw new ServiceError(
        "Unit number already exists in this building.",
        409,
      );
    }
    if (error.code === "23503") {
      throw new ServiceError("Selected building does not exist.", 404);
    }
    throw new ServiceError("Unable to create unit.", 500);
  }

  return data;
}

export async function updateUnit(
  id: string,
  input: UpdateUnitInput,
): Promise<UnitRow> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const target = store.units.find((u) => u.id === id);
    if (!target) {
      throw new ServiceError("Unit not found.", 404);
    }

    const nextBuildingId = input.buildingId ?? target.building_id;
    const nextUnitNo = input.unitNo ?? target.unit_no;

    const duplicate = store.units.some(
      (u) =>
        u.id !== id &&
        u.building_id === nextBuildingId &&
        u.unit_no.toLowerCase() === nextUnitNo.toLowerCase(),
    );
    if (duplicate) {
      throw new ServiceError(
        "Unit number already exists in this building.",
        409,
      );
    }

    target.building_id = nextBuildingId;
    target.unit_no = nextUnitNo;
    if (input.status !== undefined) target.status = input.status;
    target.updated_at = new Date().toISOString();
    return { ...target };
  }

  const supabase = await createServerSupabaseClient();
  const updatePayload: Record<string, unknown> = {};
  if (input.buildingId !== undefined) updatePayload.building_id = input.buildingId;
  if (input.unitNo !== undefined) updatePayload.unit_no = input.unitNo;
  if (input.status !== undefined) updatePayload.status = input.status;

  const { data, error } = await supabase
    .from("units")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .maybeSingle<UnitRow>();

  if (error) {
    if (error.code === "23505") {
      throw new ServiceError(
        "Unit number already exists in this building.",
        409,
      );
    }
    throw new ServiceError("Unable to update unit.", 500);
  }
  if (!data) {
    throw new ServiceError("Unit not found.", 404);
  }
  return data;
}

export async function listHomeowners(filters?: {
  search?: string;
  status?: string;
}): Promise<HomeownerListItem[]> {
  const search = filters?.search?.trim().toLowerCase() ?? "";
  const status = filters?.status?.trim() ?? "";

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    return store.homeowners
      .filter((h) => {
        if (status && status !== "all" && h.status !== status) return false;
        return true;
      })
      .map((h) => {
        const ownedLinks = store.unitOwners.filter(
          (uo) => uo.homeowner_id === h.id && uo.is_current,
        );
        const units = ownedLinks
          .map((link) => {
            const unit = store.units.find((u) => u.id === link.unit_id);
            if (!unit) return null;
            const building = store.buildings.find(
              (b) => b.id === unit.building_id,
            );
            return {
              unitId: unit.id,
              unitCode: unit.unit_code,
              unitNo: unit.unit_no,
              buildingNo: building?.building_no ?? "Unknown",
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        return {
          ...h,
          fullName: formatPersonFullName(h),
          units,
        };
      })
      .filter((item) => {
        if (!search) return true;
        const hay = `${item.homeowner_code} ${item.fullName} ${item.email ?? ""} ${item.mobile_number ?? ""}`.toLowerCase();
        return hay.includes(search);
      })
      .sort((a, b) => a.last_name.localeCompare(b.last_name));
  }

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("homeowners")
    .select(
      `
      *,
      unit_owners (
        is_current,
        units:unit_id (
          id,
          unit_code,
          unit_no,
          buildings:building_id (building_no)
        )
      )
    `,
    )
    .order("last_name");

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    throw new ServiceError("Unable to load homeowners.", 500);
  }

  type RawHomeowner = HomeownerRow & {
    unit_owners: Array<{
      is_current: boolean;
      units: {
        id: string;
        unit_code: string;
        unit_no: string;
        buildings: { building_no: string } | null;
      } | null;
    }>;
  };

  return ((data ?? []) as unknown as RawHomeowner[])
    .map((h) => ({
      id: h.id,
      homeowner_code: h.homeowner_code,
      last_name: h.last_name,
      first_name: h.first_name,
      middle_name: h.middle_name,
      suffix: h.suffix,
      mobile_number: h.mobile_number,
      email: h.email,
      status: h.status,
      created_at: h.created_at,
      updated_at: h.updated_at,
      fullName: formatPersonFullName(h),
      units: (h.unit_owners ?? [])
        .filter((uo) => uo.is_current && uo.units)
        .map((uo) => ({
          unitId: uo.units!.id,
          unitCode: uo.units!.unit_code,
          unitNo: uo.units!.unit_no,
          buildingNo: uo.units!.buildings?.building_no ?? "Unknown",
        })),
    }))
    .filter((item) => {
      if (!search) return true;
      const hay = `${item.homeowner_code} ${item.fullName} ${item.email ?? ""} ${item.mobile_number ?? ""}`.toLowerCase();
      return hay.includes(search);
    });
}

export async function createHomeowner(
  input: CreateHomeownerInput,
): Promise<HomeownerRow> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    store.sequences.homeowner += 1;
    const now = new Date().toISOString();
    const row: HomeownerRow = {
      id: crypto.randomUUID(),
      homeowner_code: makeCode("OWN", store.sequences.homeowner),
      last_name: input.lastName,
      first_name: input.firstName,
      middle_name: input.middleName || null,
      suffix: input.suffix || null,
      mobile_number: input.mobileNumber || null,
      email: input.email || null,
      status: "active",
      created_at: now,
      updated_at: now,
    };
    store.homeowners.push(row);
    return row;
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("homeowners")
    .insert({
      homeowner_code: makeCode("OWN"),
      last_name: input.lastName,
      first_name: input.firstName,
      middle_name: input.middleName || null,
      suffix: input.suffix || null,
      mobile_number: input.mobileNumber || null,
      email: input.email || null,
      status: "active",
    })
    .select("*")
    .single<HomeownerRow>();

  if (error) {
    throw new ServiceError("Unable to register homeowner.", 500);
  }
  return data;
}

export async function updateHomeowner(
  id: string,
  input: UpdateHomeownerInput,
): Promise<HomeownerRow> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const target = store.homeowners.find((h) => h.id === id);
    if (!target) {
      throw new ServiceError("Homeowner not found.", 404);
    }

    if (input.lastName !== undefined) target.last_name = input.lastName;
    if (input.firstName !== undefined) target.first_name = input.firstName;
    if (input.middleName !== undefined) {
      target.middle_name = input.middleName || null;
    }
    if (input.suffix !== undefined) target.suffix = input.suffix || null;
    if (input.mobileNumber !== undefined) {
      target.mobile_number = input.mobileNumber || null;
    }
    if (input.email !== undefined) target.email = input.email || null;
    if (input.status !== undefined) target.status = input.status;
    target.updated_at = new Date().toISOString();
    return { ...target };
  }

  const supabase = await createServerSupabaseClient();
  const updatePayload: Record<string, unknown> = {};
  if (input.lastName !== undefined) updatePayload.last_name = input.lastName;
  if (input.firstName !== undefined) updatePayload.first_name = input.firstName;
  if (input.middleName !== undefined) {
    updatePayload.middle_name = input.middleName || null;
  }
  if (input.suffix !== undefined) updatePayload.suffix = input.suffix || null;
  if (input.mobileNumber !== undefined) {
    updatePayload.mobile_number = input.mobileNumber || null;
  }
  if (input.email !== undefined) updatePayload.email = input.email || null;
  if (input.status !== undefined) updatePayload.status = input.status;

  const { data, error } = await supabase
    .from("homeowners")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .maybeSingle<HomeownerRow>();

  if (error) {
    throw new ServiceError("Unable to update homeowner.", 500);
  }
  if (!data) {
    throw new ServiceError("Homeowner not found.", 404);
  }
  return data;
}

export async function assignUnitOwner(
  input: AssignUnitOwnerInput,
): Promise<{ unitId: string; homeownerId: string }> {
  const startDate =
    input.ownershipStartDate ?? new Date().toISOString().slice(0, 10);

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const unit = store.units.find((u) => u.id === input.unitId);
    if (!unit) throw new ServiceError("Unit not found.", 404);

    const homeowner = store.homeowners.find((h) => h.id === input.homeownerId);
    if (!homeowner) throw new ServiceError("Homeowner not found.", 404);

    const now = new Date().toISOString();
    // Preserve ownership history by closing any prior current owner for this unit
    for (const record of store.unitOwners) {
      if (record.unit_id === input.unitId && record.is_current) {
        if (record.homeowner_id === input.homeownerId) {
          return { unitId: input.unitId, homeownerId: input.homeownerId };
        }
        record.is_current = false;
        record.ownership_end_date = startDate;
        record.updated_at = now;
      }
    }

    store.unitOwners.push({
      id: crypto.randomUUID(),
      unit_id: input.unitId,
      homeowner_id: input.homeownerId,
      ownership_start_date: startDate,
      ownership_end_date: null,
      is_current: true,
      created_at: now,
      updated_at: now,
    });

    return { unitId: input.unitId, homeownerId: input.homeownerId };
  }

  const supabase = await createServerSupabaseClient();

  // Close previous active ownership record for this unit (preserves history)
  const { error: closeError } = await supabase
    .from("unit_owners")
    .update({
      is_current: false,
      ownership_end_date: startDate,
    })
    .eq("unit_id", input.unitId)
    .eq("is_current", true);

  if (closeError) {
    throw new ServiceError("Unable to update previous ownership record.", 500);
  }

  const { error: insertError } = await supabase.from("unit_owners").insert({
    unit_id: input.unitId,
    homeowner_id: input.homeownerId,
    ownership_start_date: startDate,
    is_current: true,
  });

  if (insertError) {
    if (insertError.code === "23503") {
      throw new ServiceError("Unit or homeowner record does not exist.", 404);
    }
    throw new ServiceError("Unable to assign homeowner to unit.", 500);
  }

  return { unitId: input.unitId, homeownerId: input.homeownerId };
}

export async function getUnitDetails(
  unitId: string,
): Promise<UnitDetailView | null> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const unit = store.units.find((u) => u.id === unitId);
    if (!unit) return null;

    const building = store.buildings.find((b) => b.id === unit.building_id);
    if (!building) return null;

    const links = store.unitOwners
      .filter((uo) => uo.unit_id === unitId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    const currentLink = links.find((l) => l.is_current);
    const currentHomeowner = currentLink
      ? store.homeowners.find((h) => h.id === currentLink.homeowner_id)
      : undefined;

    return {
      unit,
      building,
      currentOwner:
        currentLink && currentHomeowner
          ? {
              homeownerId: currentHomeowner.id,
              homeownerCode: currentHomeowner.homeowner_code,
              firstName: currentHomeowner.first_name,
              middleName: currentHomeowner.middle_name,
              lastName: currentHomeowner.last_name,
              suffix: currentHomeowner.suffix,
              fullName: formatPersonFullName(currentHomeowner),
              mobileNumber: currentHomeowner.mobile_number,
              email: currentHomeowner.email,
              ownershipStartDate: currentLink.ownership_start_date,
            }
          : null,
      ownershipHistory: links.map((link) => {
        const owner = store.homeowners.find((h) => h.id === link.homeowner_id);
        return {
          id: link.id,
          homeownerId: link.homeowner_id,
          fullName: owner ? formatPersonFullName(owner) : "Unknown Homeowner",
          ownershipStartDate: link.ownership_start_date,
          ownershipEndDate: link.ownership_end_date,
          isCurrent: link.is_current,
        };
      }),
      residents: store.residents
        .filter((r) => r.unit_id === unitId)
        .map((r) => ({
          id: r.id,
          residentCode: r.resident_code,
          firstName: r.first_name,
          middleName: r.middle_name,
          lastName: r.last_name,
          suffix: r.suffix,
          fullName: formatPersonFullName(r),
          relationshipToOwner: r.relationship_to_owner,
          mobileNumber: r.mobile_number,
          email: r.email,
          companyName: r.company_name,
          position: r.position,
          workAddress: r.work_address,
          status: r.status,
        })),
      vehicles: store.homeownerVehicles
        .filter(
          (v) =>
            v.unit_id === unitId ||
            (currentHomeowner && v.homeowner_id === currentHomeowner.id),
        )
        .map((v) => ({
          id: v.id,
          homeownerId: v.homeowner_id,
          vehicleType: v.vehicle_type,
          plateNumber: v.plate_number,
          makeModel: v.make_model,
          color: v.color,
        })),
      pets: store.homeownerPets
        .filter(
          (p) =>
            p.unit_id === unitId ||
            (currentHomeowner && p.homeowner_id === currentHomeowner.id),
        )
        .map((p) => ({
          id: p.id,
          homeownerId: p.homeowner_id,
          petName: p.pet_name,
          petType: p.pet_type,
          breed: p.breed,
          color: p.color,
          notes: p.notes,
        })),
      guestHistory: [],
      entryExitHistory: [],
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data: unitData, error: unitError } = await supabase
    .from("units")
    .select(
      `
      *,
      buildings:building_id (*)
    `,
    )
    .eq("id", unitId)
    .maybeSingle();

  if (unitError || !unitData || !unitData.buildings) {
    return null;
  }

  const [ownersRes, residentsRes, visitsRes, resLogsRes, guestLogsRes] =
    await Promise.all([
      supabase
        .from("unit_owners")
        .select(
          `
          id,
          homeowner_id,
          ownership_start_date,
          ownership_end_date,
          is_current,
          homeowners:homeowner_id (homeowner_code, first_name, middle_name, last_name, suffix, mobile_number, email)
        `,
        )
        .eq("unit_id", unitId)
        .order("created_at", { ascending: false }),
      supabase
        .from("residents")
        .select(
          "id, resident_code, first_name, middle_name, last_name, suffix, relationship_to_owner, mobile_number, email, company_name, position, work_address, status",
        )
        .eq("unit_id", unitId)
        .order("last_name"),
      supabase
        .from("guest_visits")
        .select(
          `
          id,
          visit_code,
          snapshot_host_name,
          purpose_of_visit,
          expected_visit_date,
          visit_status,
          guests:guest_id (first_name, middle_name, last_name, suffix)
        `,
        )
        .eq("unit_id", unitId)
        .order("expected_visit_date", { ascending: false })
        .limit(20),
      supabase
        .from("resident_logs")
        .select(
          "id, snapshot_resident_name, check_in_at, check_out_at, entry_status",
        )
        .eq("unit_id", unitId)
        .order("check_in_at", { ascending: false })
        .limit(20),
      supabase
        .from("guest_logs")
        .select(
          "id, snapshot_guest_name, check_in_at, check_out_at, entry_status",
        )
        .eq("snapshot_unit_no", unitData.unit_no as string)
        .order("check_in_at", { ascending: false })
        .limit(20),
    ]);

  type OwnerJoin = {
    id: string;
    homeowner_id: string;
    ownership_start_date: string;
    ownership_end_date: string | null;
    is_current: boolean;
    homeowners: {
      homeowner_code: string;
      first_name: string;
      middle_name: string | null;
      last_name: string;
      suffix: string | null;
      mobile_number: string | null;
      email: string | null;
    } | null;
  };

  const owners = (ownersRes.data ?? []) as unknown as OwnerJoin[];
  const current = owners.find((o) => o.is_current && o.homeowners);

  const unitOwnerIds = Array.from(
    new Set(owners.map((o) => o.homeowner_id).filter(Boolean)),
  );
  const [unitVehiclesRes, ownerVehiclesRes, unitPetsRes, ownerPetsRes] =
    await Promise.all([
      supabase
        .from("homeowner_vehicles")
        .select("id, homeowner_id, vehicle_type, plate_number, make_model, color")
        .eq("unit_id", unitId),
      unitOwnerIds.length > 0
        ? supabase
            .from("homeowner_vehicles")
            .select(
              "id, homeowner_id, vehicle_type, plate_number, make_model, color",
            )
            .in("homeowner_id", unitOwnerIds)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
      supabase
        .from("homeowner_pets")
        .select("id, homeowner_id, pet_name, pet_type, breed, color, notes")
        .eq("unit_id", unitId),
      unitOwnerIds.length > 0
        ? supabase
            .from("homeowner_pets")
            .select("id, homeowner_id, pet_name, pet_type, breed, color, notes")
            .in("homeowner_id", unitOwnerIds)
        : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
    ]);

  const vehicleMap = new Map<string, UnitDetailView["vehicles"][number]>();
  for (const v of [
    ...(unitVehiclesRes.data ?? []),
    ...(ownerVehiclesRes.data ?? []),
  ]) {
    const id = String(v.id);
    if (!vehicleMap.has(id)) {
      vehicleMap.set(id, {
        id,
        homeownerId: String(v.homeowner_id),
        vehicleType: v.vehicle_type as UnitDetailView["vehicles"][number]["vehicleType"],
        plateNumber: String(v.plate_number),
        makeModel: (v.make_model as string | null) ?? null,
        color: (v.color as string | null) ?? null,
      });
    }
  }

  const petMap = new Map<string, UnitDetailView["pets"][number]>();
  for (const p of [...(unitPetsRes.data ?? []), ...(ownerPetsRes.data ?? [])]) {
    const id = String(p.id);
    if (!petMap.has(id)) {
      petMap.set(id, {
        id,
        homeownerId: String(p.homeowner_id),
        petName: String(p.pet_name),
        petType: p.pet_type as UnitDetailView["pets"][number]["petType"],
        breed: (p.breed as string | null) ?? null,
        color: (p.color as string | null) ?? null,
        notes: (p.notes as string | null) ?? null,
      });
    }
  }

  const entryExitHistory = [
    ...(resLogsRes.data ?? []).map((row) => ({
      id: row.id as string,
      personType: "Resident" as const,
      personName: row.snapshot_resident_name as string,
      checkInAt: row.check_in_at as string,
      checkOutAt: (row.check_out_at as string | null) ?? null,
      entryStatus: row.entry_status as string,
    })),
    ...(guestLogsRes.data ?? []).map((row) => ({
      id: row.id as string,
      personType: "Guest" as const,
      personName: row.snapshot_guest_name as string,
      checkInAt: row.check_in_at as string,
      checkOutAt: (row.check_out_at as string | null) ?? null,
      entryStatus: row.entry_status as string,
    })),
  ]
    .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
    .slice(0, 20);

  return {
    unit: {
      id: unitData.id as string,
      unit_code: unitData.unit_code as string,
      building_id: unitData.building_id as string,
      unit_no: unitData.unit_no as string,
      status: unitData.status as RecordStatus,
      created_at: unitData.created_at as string,
      updated_at: unitData.updated_at as string,
    },
    building: unitData.buildings as unknown as BuildingRow,
    currentOwner:
      current && current.homeowners
        ? {
            homeownerId: current.homeowner_id,
            homeownerCode: current.homeowners.homeowner_code,
            firstName: current.homeowners.first_name,
            middleName: current.homeowners.middle_name,
            lastName: current.homeowners.last_name,
            suffix: current.homeowners.suffix,
            fullName: formatPersonFullName(current.homeowners),
            mobileNumber: current.homeowners.mobile_number,
            email: current.homeowners.email,
            ownershipStartDate: current.ownership_start_date,
          }
        : null,
    ownershipHistory: owners.map((o) => ({
      id: o.id,
      homeownerId: o.homeowner_id,
      fullName: o.homeowners
        ? formatPersonFullName(o.homeowners)
        : "Unknown Homeowner",
      ownershipStartDate: o.ownership_start_date,
      ownershipEndDate: o.ownership_end_date,
      isCurrent: o.is_current,
    })),
    residents: (residentsRes.data ?? []).map((r) => ({
      id: r.id as string,
      residentCode: r.resident_code as string,
      firstName: r.first_name as string,
      middleName: (r.middle_name as string | null) ?? null,
      lastName: r.last_name as string,
      suffix: (r.suffix as string | null) ?? null,
      fullName: formatPersonFullName({
        first_name: r.first_name as string,
        middle_name: r.middle_name as string | null,
        last_name: r.last_name as string,
        suffix: r.suffix as string | null,
      }),
      relationshipToOwner: r.relationship_to_owner as string,
      mobileNumber: (r.mobile_number as string | null) ?? null,
      email: (r.email as string | null) ?? null,
      companyName: (r.company_name as string | null) ?? null,
      position: (r.position as string | null) ?? null,
      workAddress: (r.work_address as string | null) ?? null,
      status: r.status as RecordStatus,
    })),
    vehicles: Array.from(vehicleMap.values()),
    pets: Array.from(petMap.values()),
    guestHistory: (visitsRes.data ?? []).map((v) => {
      const g = (v as unknown as {
        guests: {
          first_name: string;
          middle_name: string | null;
          last_name: string;
          suffix: string | null;
        } | null;
      }).guests;
      return {
        id: v.id as string,
        visitCode: v.visit_code as string,
        guestName: g ? formatPersonFullName(g) : "Guest",
        hostName: v.snapshot_host_name as string,
        purposeOfVisit: v.purpose_of_visit as string,
        expectedVisitDate: v.expected_visit_date as string,
        visitStatus: v.visit_status as string,
      };
    }),
    entryExitHistory,
  };
}
