import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSessionProfile, isSetupPreviewAllowed } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewHomeownerPetRow,
  type PreviewHomeownerVehicleRow,
  type PreviewResidentLogPetRow,
  type PreviewResidentLogRow,
} from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatPersonFullName } from "@/services/property.service";
import type { ResidentRow } from "@/types/database";
import { uuidSchema } from "@/validations/common";

export interface LogbookRecordDetailsResponse {
  log: PreviewResidentLogRow;
  accompanyingResidents: Array<{
    logId: string;
    residentId: string;
    residentName: string;
    residentCode: string;
    entryStatus: string;
  }>;
  accompanyingPets: PreviewResidentLogPetRow[];
  residentProfile: {
    id: string;
    residentCode: string;
    fullName: string;
    relationshipToOwner: string;
    buildingNo: string;
    unitNo: string;
    email: string | null;
    mobileNumber: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    civilStatus: string | null;
    companyName: string | null;
    position: string | null;
    workAddress: string | null;
    status: string;
  } | null;
  householdResidents: Array<{
    id: string;
    residentCode: string;
    fullName: string;
    relationshipToOwner: string;
    status: string;
  }>;
  householdPets: PreviewHomeownerPetRow[];
  householdVehicles: PreviewHomeownerVehicleRow[];
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSessionProfile();
  if (!session) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid log record identifier." },
      { status: 400 },
    );
  }

  const role = session.profile.role;
  const canViewSensitive = role === "admin" || role === "homeowner";

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    const log = store.residentLogs.find((l) => l.id === id);
    if (!log) {
      return NextResponse.json({ error: "Record not found." }, { status: 404 });
    }

    const resident = store.residents.find((r) => r.id === log.resident_id);
    if (
      role === "homeowner" &&
      resident &&
      resident.homeowner_id !== session.profile.homeowner_id
    ) {
      return NextResponse.json({ error: "Access not allowed." }, { status: 403 });
    }

    const homeownerId = resident?.homeowner_id ?? null;
    const accompanyingResidents = log.check_in_group_id
      ? store.residentLogs
          .filter(
            (l) =>
              l.check_in_group_id === log.check_in_group_id && l.id !== log.id,
          )
          .map((l) => ({
            logId: l.id,
            residentId: l.resident_id,
            residentName: l.snapshot_resident_name,
            residentCode: l.snapshot_resident_code,
            entryStatus: l.entry_status,
          }))
      : [];

    const accompanyingPets = store.residentLogPets.filter(
      (p) => p.resident_log_id === log.id,
    );

    const householdResidents = homeownerId
      ? store.residents
          .filter((r) => r.homeowner_id === homeownerId)
          .map((r) => ({
            id: r.id,
            residentCode: r.resident_code,
            fullName: formatPersonFullName(r),
            relationshipToOwner: r.relationship_to_owner,
            status: r.status,
          }))
      : [];

    const householdPets = homeownerId
      ? store.homeownerPets.filter((p) => p.homeowner_id === homeownerId)
      : [];
    const householdVehicles = homeownerId
      ? store.homeownerVehicles.filter((v) => v.homeowner_id === homeownerId)
      : [];

    const data: LogbookRecordDetailsResponse = {
      log,
      accompanyingResidents,
      accompanyingPets,
      residentProfile: resident
        ? {
            id: resident.id,
            residentCode: resident.resident_code,
            fullName: formatPersonFullName(resident),
            relationshipToOwner: resident.relationship_to_owner,
            buildingNo: log.snapshot_building_no,
            unitNo: log.snapshot_unit_no,
            email: canViewSensitive ? resident.email : null,
            mobileNumber: canViewSensitive ? resident.mobile_number : null,
            dateOfBirth: canViewSensitive ? resident.date_of_birth : null,
            gender: canViewSensitive ? resident.gender : null,
            civilStatus: canViewSensitive ? resident.civil_status : null,
            companyName: canViewSensitive ? resident.company_name : null,
            position: canViewSensitive ? resident.position : null,
            workAddress: canViewSensitive ? resident.work_address : null,
            status: resident.status,
          }
        : null,
      householdResidents,
      householdPets,
      householdVehicles,
    };

    return NextResponse.json({ data });
  }

  const supabase = await createServerSupabaseClient();
  const { data: logRow } = await supabase
    .from("resident_logs")
    .select("*")
    .eq("id", id)
    .maybeSingle<PreviewResidentLogRow>();

  if (!logRow) {
    return NextResponse.json({ error: "Record not found." }, { status: 404 });
  }

  const { data: residentRow } = await supabase
    .from("residents")
    .select("*")
    .eq("id", logRow.resident_id)
    .maybeSingle<ResidentRow>();

  if (
    role === "homeowner" &&
    (!residentRow || residentRow.homeowner_id !== session.profile.homeowner_id)
  ) {
    return NextResponse.json({ error: "Access not allowed." }, { status: 403 });
  }

  const homeownerId = residentRow?.homeowner_id ?? null;

  const [groupRes, logPetsRes, houseRes, housePetsRes, houseVehRes] =
    await Promise.all([
      logRow.check_in_group_id
        ? supabase
            .from("resident_logs")
            .select(
              "id, resident_id, snapshot_resident_name, snapshot_resident_code, entry_status",
            )
            .eq("check_in_group_id", logRow.check_in_group_id)
            .neq("id", logRow.id)
        : Promise.resolve({ data: [] }),
      supabase
        .from("resident_log_pets")
        .select("*")
        .eq("resident_log_id", logRow.id),
      homeownerId
        ? supabase
            .from("residents")
            .select(
              "id, resident_code, first_name, middle_name, last_name, suffix, relationship_to_owner, status",
            )
            .eq("homeowner_id", homeownerId)
        : Promise.resolve({ data: [] }),
      homeownerId
        ? supabase
            .from("homeowner_pets")
            .select("*")
            .eq("homeowner_id", homeownerId)
        : Promise.resolve({ data: [] }),
      homeownerId
        ? supabase
            .from("homeowner_vehicles")
            .select("*")
            .eq("homeowner_id", homeownerId)
        : Promise.resolve({ data: [] }),
    ]);

  const data: LogbookRecordDetailsResponse = {
    log: logRow,
    accompanyingResidents: (groupRes.data ?? []).map((r) => ({
      logId: String(r.id),
      residentId: String(r.resident_id),
      residentName: String(r.snapshot_resident_name),
      residentCode: String(r.snapshot_resident_code),
      entryStatus: String(r.entry_status),
    })),
    accompanyingPets: (logPetsRes.data ?? []) as PreviewResidentLogPetRow[],
    residentProfile: residentRow
      ? {
          id: residentRow.id,
          residentCode: residentRow.resident_code,
          fullName: formatPersonFullName(residentRow),
          relationshipToOwner: residentRow.relationship_to_owner,
          buildingNo: logRow.snapshot_building_no,
          unitNo: logRow.snapshot_unit_no,
          email: canViewSensitive ? residentRow.email : null,
          mobileNumber: canViewSensitive ? residentRow.mobile_number : null,
          dateOfBirth: canViewSensitive ? residentRow.date_of_birth : null,
          gender: canViewSensitive ? residentRow.gender : null,
          civilStatus: canViewSensitive ? residentRow.civil_status : null,
          companyName: canViewSensitive ? residentRow.company_name : null,
          position: canViewSensitive ? residentRow.position : null,
          workAddress: canViewSensitive ? residentRow.work_address : null,
          status: residentRow.status,
        }
      : null,
    householdResidents: (houseRes.data ?? []).map((r) => ({
      id: String(r.id),
      residentCode: String(r.resident_code),
      fullName: formatPersonFullName({
        first_name: String(r.first_name),
        middle_name: (r.middle_name as string | null) ?? null,
        last_name: String(r.last_name),
        suffix: (r.suffix as string | null) ?? null,
      }),
      relationshipToOwner: String(r.relationship_to_owner),
      status: String(r.status),
    })),
    householdPets: (housePetsRes.data ?? []) as PreviewHomeownerPetRow[],
    householdVehicles: (houseVehRes.data ?? []) as PreviewHomeownerVehicleRow[],
  };

  return NextResponse.json({ data });
}
