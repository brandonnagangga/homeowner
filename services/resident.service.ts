import crypto from "node:crypto";
import QRCode from "qrcode";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { generateSecureToken } from "@/lib/qr";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  formatPersonFullName,
  ServiceError,
} from "@/services/property.service";
import type { ResidentRow } from "@/types/database";
import type {
  CreateResidentInput,
  UpdateResidentInput,
} from "@/validations/resident";

export interface ResidentListItem extends ResidentRow {
  fullName: string;
  buildingNo: string;
  unitNo: string;
  homeownerName: string;
  qrStatus: "active" | "none";
}

export interface ResidentQrCardData {
  associationName: string;
  residentId: string;
  residentCode: string;
  fullName: string;
  buildingNo: string;
  unitNo: string;
  tokenPrefix: string;
  rawToken: string;
  qrDataUrl: string;
  issuedAt: string;
}

export interface ResidentProfileDetail {
  resident: ResidentListItem;
  emergencyContacts: Array<{
    id: string;
    fullName: string;
    last_name: string;
    first_name: string;
    middle_name: string | null;
    suffix: string | null;
    contact_number: string;
    relationship: string;
  }>;
  qrHistory: Array<{
    id: string;
    tokenPrefix: string;
    status: string;
    issuedAt: string;
    revokedAt: string | null;
    revocationReason: string | null;
  }>;
  activeQrCard: ResidentQrCardData | null;
  guests: Array<{
    id: string;
    visitCode: string;
    guestName: string;
    purposeOfVisit: string;
    expectedVisitDate: string;
    visitStatus: string;
  }>;
  logs: Array<{
    id: string;
    checkInAt: string;
    checkOutAt: string | null;
    checkInLocation: string;
    checkOutLocation: string | null;
    durationMinutes: number | null;
    entryStatus: string;
  }>;
  historyLogs: Array<{
    id: string;
    originalRecordId: string;
    checkInAt: string;
    checkOutAt: string;
    checkInLocation: string;
    checkOutLocation: string;
    durationMinutes: number;
    originalExportCode: string;
  }>;
}

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

function makeCode(prefix: string, seq?: number): string {
  if (typeof seq === "number") {
    return `${prefix}-${String(seq).padStart(4, "0")}`;
  }
  return `${prefix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function renderQrDataUrl(tokenValue: string): Promise<string> {
  return QRCode.toDataURL(tokenValue, {
    width: 280,
    margin: 2,
    color: {
      dark: "#1F2937",
      light: "#FFFFFF",
    },
  });
}

export async function listResidents(filters?: {
  search?: string;
  status?: string;
  buildingId?: string;
}): Promise<ResidentListItem[]> {
  const search = filters?.search?.trim().toLowerCase() ?? "";
  const status = filters?.status?.trim() ?? "";
  const buildingId = filters?.buildingId?.trim() ?? "";

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    return store.residents
      .filter((r) => {
        if (status && status !== "all" && r.status !== status) return false;
        const unit = store.units.find((u) => u.id === r.unit_id);
        if (buildingId && buildingId !== "all" && unit?.building_id !== buildingId) {
          return false;
        }
        return true;
      })
      .map((r) => {
        const unit = store.units.find((u) => u.id === r.unit_id);
        const building = unit
          ? store.buildings.find((b) => b.id === unit.building_id)
          : undefined;
        const homeowner = store.homeowners.find((h) => h.id === r.homeowner_id);
        const hasActiveQr = store.residentQrCodes.some(
          (q) => q.resident_id === r.id && q.status === "active",
        );

        return {
          ...r,
          fullName: formatPersonFullName(r),
          buildingNo: building?.building_no ?? "—",
          unitNo: unit?.unit_no ?? "—",
          homeownerName: homeowner ? formatPersonFullName(homeowner) : "—",
          qrStatus: hasActiveQr ? ("active" as const) : ("none" as const),
        };
      })
      .filter((item) => {
        if (!search) return true;
        const hay =
          `${item.resident_code} ${item.fullName} ${item.buildingNo} ${item.unitNo} ${item.homeownerName}`.toLowerCase();
        return hay.includes(search);
      })
      .sort((a, b) => a.last_name.localeCompare(b.last_name));
  }

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("residents")
    .select(
      `
      *,
      units:unit_id (unit_no, building_id, buildings:building_id (building_no)),
      homeowners:homeowner_id (first_name, middle_name, last_name, suffix),
      resident_qr_codes (id, status)
    `,
    )
    .order("last_name");

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    throw new ServiceError("Unable to load residents.", 500);
  }

  type RawResident = ResidentRow & {
    units: {
      unit_no: string;
      building_id: string;
      buildings: { building_no: string } | null;
    } | null;
    homeowners: {
      first_name: string;
      middle_name: string | null;
      last_name: string;
      suffix: string | null;
    } | null;
    resident_qr_codes: Array<{ id: string; status: string }>;
  };

  return ((data ?? []) as unknown as RawResident[])
    .filter((r) => {
      if (buildingId && buildingId !== "all" && r.units?.building_id !== buildingId) {
        return false;
      }
      return true;
    })
    .map((r) => ({
      ...r,
      fullName: formatPersonFullName(r),
      buildingNo: r.units?.buildings?.building_no ?? "—",
      unitNo: r.units?.unit_no ?? "—",
      homeownerName: r.homeowners ? formatPersonFullName(r.homeowners) : "—",
      qrStatus: r.resident_qr_codes?.some((q) => q.status === "active")
        ? ("active" as const)
        : ("none" as const),
    }))
    .filter((item) => {
      if (!search) return true;
      const hay =
        `${item.resident_code} ${item.fullName} ${item.buildingNo} ${item.unitNo} ${item.homeownerName}`.toLowerCase();
      return hay.includes(search);
    });
}

export async function createResident(
  input: CreateResidentInput,
  actorEmail: string,
): Promise<{ resident: ResidentRow; qrToken: string }> {
  const { rawToken, tokenHash, tokenPrefix } = generateSecureToken("RES");

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const unit = store.units.find((u) => u.id === input.unitId);
    if (!unit) throw new ServiceError("Selected unit does not exist.", 404);
    const homeowner = store.homeowners.find((h) => h.id === input.homeownerId);
    if (!homeowner) {
      throw new ServiceError("Selected homeowner does not exist.", 404);
    }

    store.sequences.resident += 1;
    const now = new Date().toISOString();
    const resident: ResidentRow = {
      id: crypto.randomUUID(),
      resident_code: makeCode("RES", store.sequences.resident),
      unit_id: input.unitId,
      homeowner_id: input.homeownerId,
      relationship_to_owner: input.relationshipToOwner,
      last_name: input.lastName,
      first_name: input.firstName,
      middle_name: input.middleName || null,
      suffix: input.suffix || null,
      date_of_birth: input.dateOfBirth || null,
      gender: input.gender || null,
      civil_status: input.civilStatus || null,
      mobile_number: input.mobileNumber || null,
      email: input.email || null,
      company_name: input.companyName || null,
      position: input.position || null,
      work_address: input.workAddress || null,
      date_accomplished: input.dateAccomplished || null,
      status: "active",
      registered_by: null,
      created_at: now,
      updated_at: now,
    };

    store.residents.push(resident);
    store.emergencyContacts.push({
      id: crypto.randomUUID(),
      resident_id: resident.id,
      last_name: input.emergencyLastName,
      first_name: input.emergencyFirstName,
      middle_name: input.emergencyMiddleName || null,
      suffix: input.emergencySuffix || null,
      contact_number: input.emergencyContactNumber,
      relationship: input.emergencyRelationship,
      is_primary: true,
      created_at: now,
      updated_at: now,
    });
    store.residentQrCodes.push({
      id: crypto.randomUUID(),
      resident_id: resident.id,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      raw_token_preview: rawToken,
      status: "active",
      issued_by: null,
      issued_at: now,
      revoked_at: null,
      revocation_reason: null,
    });
    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Resident Registration",
      entity_type: "resident",
      entity_id: resident.resident_code,
      reason: "Initial registration and QR pass generation",
      created_at: now,
    });

    return { resident, qrToken: rawToken };
  }

  const supabase = await createServerSupabaseClient();
  const { data: resident, error: resError } = await supabase
    .from("residents")
    .insert({
      resident_code: makeCode("RES"),
      unit_id: input.unitId,
      homeowner_id: input.homeownerId,
      relationship_to_owner: input.relationshipToOwner,
      last_name: input.lastName,
      first_name: input.firstName,
      middle_name: input.middleName || null,
      suffix: input.suffix || null,
      date_of_birth: input.dateOfBirth || null,
      gender: input.gender || null,
      civil_status: input.civilStatus || null,
      mobile_number: input.mobileNumber || null,
      email: input.email || null,
      company_name: input.companyName || null,
      position: input.position || null,
      work_address: input.workAddress || null,
      date_accomplished: input.dateAccomplished || null,
      status: "active",
    })
    .select("*")
    .single<ResidentRow>();

  if (resError || !resident) {
    throw new ServiceError("Unable to register resident.", 500);
  }

  await supabase.from("emergency_contacts").insert({
    resident_id: resident.id,
    last_name: input.emergencyLastName,
    first_name: input.emergencyFirstName,
    middle_name: input.emergencyMiddleName || null,
    suffix: input.emergencySuffix || null,
    contact_number: input.emergencyContactNumber,
    relationship: input.emergencyRelationship,
    is_primary: true,
  });

  await supabase.from("resident_qr_codes").insert({
    resident_id: resident.id,
    token_hash: tokenHash,
    token_prefix: tokenPrefix,
    status: "active",
  });

  await supabase.from("audit_logs").insert({
    actor_email: actorEmail,
    action: "Resident Registration",
    entity_type: "resident",
    entity_id: resident.resident_code,
    reason: "Initial registration and QR pass generation",
  });

  return { resident, qrToken: rawToken };
}

export async function updateResident(
  id: string,
  input: UpdateResidentInput,
  actorEmail: string,
): Promise<ResidentRow> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const target = store.residents.find((r) => r.id === id);
    if (!target) throw new ServiceError("Resident not found.", 404);

    if (input.relationshipToOwner !== undefined) {
      target.relationship_to_owner = input.relationshipToOwner;
    }
    if (input.lastName !== undefined) target.last_name = input.lastName;
    if (input.firstName !== undefined) target.first_name = input.firstName;
    if (input.middleName !== undefined) {
      target.middle_name = input.middleName || null;
    }
    if (input.suffix !== undefined) target.suffix = input.suffix || null;
    if (input.dateOfBirth !== undefined) {
      target.date_of_birth = input.dateOfBirth || null;
    }
    if (input.gender !== undefined) target.gender = input.gender || null;
    if (input.civilStatus !== undefined) {
      target.civil_status = input.civilStatus || null;
    }
    if (input.mobileNumber !== undefined) {
      target.mobile_number = input.mobileNumber || null;
    }
    if (input.email !== undefined) target.email = input.email || null;
    if (input.companyName !== undefined) {
      target.company_name = input.companyName || null;
    }
    if (input.position !== undefined) target.position = input.position || null;
    if (input.workAddress !== undefined) {
      target.work_address = input.workAddress || null;
    }
    if (input.unitId !== undefined) target.unit_id = input.unitId;
    if (input.homeownerId !== undefined) target.homeowner_id = input.homeownerId;
    if (input.dateAccomplished !== undefined) {
      target.date_accomplished = input.dateAccomplished || null;
    }
    if (input.status !== undefined) target.status = input.status;
    target.updated_at = new Date().toISOString();

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Resident Updates",
      entity_type: "resident",
      entity_id: target.resident_code,
      reason: "Updated resident record",
      created_at: target.updated_at,
    });

    return { ...target };
  }

  const supabase = await createServerSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (input.relationshipToOwner !== undefined) {
    payload.relationship_to_owner = input.relationshipToOwner;
  }
  if (input.lastName !== undefined) payload.last_name = input.lastName;
  if (input.firstName !== undefined) payload.first_name = input.firstName;
  if (input.middleName !== undefined) payload.middle_name = input.middleName || null;
  if (input.suffix !== undefined) payload.suffix = input.suffix || null;
  if (input.dateOfBirth !== undefined) payload.date_of_birth = input.dateOfBirth || null;
  if (input.gender !== undefined) payload.gender = input.gender || null;
  if (input.civilStatus !== undefined) payload.civil_status = input.civilStatus || null;
  if (input.mobileNumber !== undefined) payload.mobile_number = input.mobileNumber || null;
  if (input.email !== undefined) payload.email = input.email || null;
  if (input.companyName !== undefined) payload.company_name = input.companyName || null;
  if (input.position !== undefined) payload.position = input.position || null;
  if (input.workAddress !== undefined) payload.work_address = input.workAddress || null;
  if (input.unitId !== undefined) payload.unit_id = input.unitId;
  if (input.homeownerId !== undefined) payload.homeowner_id = input.homeownerId;
  if (input.dateAccomplished !== undefined) {
    payload.date_accomplished = input.dateAccomplished || null;
  }
  if (input.status !== undefined) payload.status = input.status;

  const { data, error } = await supabase
    .from("residents")
    .update(payload)
    .eq("id", id)
    .select("*")
    .maybeSingle<ResidentRow>();

  if (error) throw new ServiceError("Unable to update resident.", 500);
  if (!data) throw new ServiceError("Resident not found.", 404);

  await supabase.from("audit_logs").insert({
    actor_email: actorEmail,
    action: "Resident Updates",
    entity_type: "resident",
    entity_id: data.resident_code,
    reason: "Updated resident record",
  });

  return data;
}

export async function replaceResidentQrPass(
  residentId: string,
  reason: string,
  actorEmail: string,
): Promise<ResidentQrCardData> {
  const { rawToken, tokenHash, tokenPrefix } = generateSecureToken("RES");
  const now = new Date().toISOString();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const resident = store.residents.find((r) => r.id === residentId);
    if (!resident) throw new ServiceError("Resident not found.", 404);

    for (const q of store.residentQrCodes) {
      if (q.resident_id === residentId && q.status === "active") {
        q.status = "revoked";
        q.revoked_at = now;
        q.revocation_reason = reason;
      }
    }

    store.residentQrCodes.push({
      id: crypto.randomUUID(),
      resident_id: residentId,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      raw_token_preview: rawToken,
      status: "active",
      issued_by: null,
      issued_at: now,
      revoked_at: null,
      revocation_reason: null,
    });

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "QR Pass Replacement",
      entity_type: "resident",
      entity_id: resident.resident_code,
      reason,
      created_at: now,
    });

    const unit = store.units.find((u) => u.id === resident.unit_id);
    const building = unit
      ? store.buildings.find((b) => b.id === unit.building_id)
      : undefined;

    return {
      associationName: String(store.settings.association_name ?? "Resident Portal"),
      residentId: resident.id,
      residentCode: resident.resident_code,
      fullName: formatPersonFullName(resident),
      buildingNo: building?.building_no ?? "—",
      unitNo: unit?.unit_no ?? "—",
      tokenPrefix,
      rawToken,
      qrDataUrl: await renderQrDataUrl(rawToken),
      issuedAt: now,
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data: resident } = await supabase
    .from("residents")
    .select(
      "*, units:unit_id (unit_no, buildings:building_id (building_no))",
    )
    .eq("id", residentId)
    .maybeSingle();

  if (!resident) throw new ServiceError("Resident not found.", 404);

  await supabase
    .from("resident_qr_codes")
    .update({
      status: "revoked",
      revoked_at: now,
      revocation_reason: reason,
    })
    .eq("resident_id", residentId)
    .eq("status", "active");

  await supabase.from("resident_qr_codes").insert({
    resident_id: residentId,
    token_hash: tokenHash,
    token_prefix: tokenPrefix,
    status: "active",
  });

  await supabase.from("audit_logs").insert({
    actor_email: actorEmail,
    action: "QR Pass Replacement",
    entity_type: "resident",
    entity_id: resident.resident_code as string,
    reason,
  });

  const unitRel = resident.units as unknown as {
    unit_no: string;
    buildings: { building_no: string } | null;
  } | null;

  return {
    associationName: "Resident Portal",
    residentId: resident.id as string,
    residentCode: resident.resident_code as string,
    fullName: formatPersonFullName(resident as unknown as ResidentRow),
    buildingNo: unitRel?.buildings?.building_no ?? "—",
    unitNo: unitRel?.unit_no ?? "—",
    tokenPrefix,
    rawToken,
    qrDataUrl: await renderQrDataUrl(rawToken),
    issuedAt: now,
  };
}

export async function getResidentProfile(
  residentId: string,
): Promise<ResidentProfileDetail | null> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const list = await listResidents();
    const resident = list.find((r) => r.id === residentId);
    if (!resident) return null;

    const contacts = store.emergencyContacts
      .filter((c) => c.resident_id === residentId)
      .map((c) => ({
        id: c.id,
        fullName: formatPersonFullName(c),
        last_name: c.last_name,
        first_name: c.first_name,
        middle_name: c.middle_name,
        suffix: c.suffix,
        contact_number: c.contact_number,
        relationship: c.relationship,
      }));

    const qrRows = store.residentQrCodes
      .filter((q) => q.resident_id === residentId)
      .sort((a, b) => b.issued_at.localeCompare(a.issued_at));
    const activeQr = qrRows.find((q) => q.status === "active");

    const activeQrCard: ResidentQrCardData | null = activeQr
      ? {
          associationName: String(
            store.settings.association_name ?? "Resident Portal",
          ),
          residentId: resident.id,
          residentCode: resident.resident_code,
          fullName: resident.fullName,
          buildingNo: resident.buildingNo,
          unitNo: resident.unitNo,
          tokenPrefix: activeQr.token_prefix,
          rawToken: activeQr.raw_token_preview,
          qrDataUrl: await renderQrDataUrl(activeQr.raw_token_preview),
          issuedAt: activeQr.issued_at,
        }
      : null;

    const guests = store.guestVisits
      .filter((v) => v.host_resident_id === residentId)
      .map((v) => {
        const guest = store.guests.find((g) => g.id === v.guest_id);
        return {
          id: v.id,
          visitCode: v.visit_code,
          guestName: guest ? formatPersonFullName(guest) : "Guest",
          purposeOfVisit: v.purpose_of_visit,
          expectedVisitDate: v.expected_visit_date,
          visitStatus: v.visit_status,
        };
      });

    const logs = store.residentLogs
      .filter((l) => l.resident_id === residentId)
      .sort((a, b) => b.check_in_at.localeCompare(a.check_in_at))
      .map((l) => ({
        id: l.id,
        checkInAt: l.check_in_at,
        checkOutAt: l.check_out_at,
        checkInLocation: l.snapshot_check_in_location,
        checkOutLocation: l.snapshot_check_out_location,
        durationMinutes: l.duration_minutes,
        entryStatus: l.entry_status,
      }));

    const historyLogs = store.historicalResidentLogs
      .filter(
        (h) =>
          h.resident_id === residentId ||
          h.original_resident_code === resident.resident_code,
      )
      .map((h) => ({
        id: h.id,
        originalRecordId: h.original_record_id,
        checkInAt: h.check_in_at,
        checkOutAt: h.check_out_at,
        checkInLocation: h.check_in_location,
        checkOutLocation: h.check_out_location,
        durationMinutes: h.duration_minutes,
        originalExportCode: h.original_export_code,
      }));

    return {
      resident,
      emergencyContacts: contacts,
      qrHistory: qrRows.map((q) => ({
        id: q.id,
        tokenPrefix: q.token_prefix,
        status: q.status,
        issuedAt: q.issued_at,
        revokedAt: q.revoked_at,
        revocationReason: q.revocation_reason,
      })),
      activeQrCard,
      guests,
      logs,
      historyLogs,
    };
  }

  const list = await listResidents();
  const resident = list.find((r) => r.id === residentId);
  if (!resident) return null;

  const supabase = await createServerSupabaseClient();
  const [contactsRes, qrRes, visitsRes, logsRes, histRes] = await Promise.all([
    supabase
      .from("emergency_contacts")
      .select("*")
      .eq("resident_id", residentId),
    supabase
      .from("resident_qr_codes")
      .select("*")
      .eq("resident_id", residentId)
      .order("issued_at", { ascending: false }),
    supabase
      .from("guest_visits")
      .select(
        "id, visit_code, purpose_of_visit, expected_visit_date, visit_status, guests:guest_id (first_name, middle_name, last_name, suffix)",
      )
      .eq("host_resident_id", residentId)
      .order("expected_visit_date", { ascending: false }),
    supabase
      .from("resident_logs")
      .select("*")
      .eq("resident_id", residentId)
      .order("check_in_at", { ascending: false }),
    supabase
      .from("historical_resident_logs")
      .select("*")
      .eq("original_resident_code", resident.resident_code)
      .order("check_in_at", { ascending: false }),
  ]);

  return {
    resident,
    emergencyContacts: (contactsRes.data ?? []).map((c) => ({
      id: c.id as string,
      fullName: formatPersonFullName({
        first_name: c.first_name as string,
        middle_name: c.middle_name as string | null,
        last_name: c.last_name as string,
        suffix: c.suffix as string | null,
      }),
      last_name: c.last_name as string,
      first_name: c.first_name as string,
      middle_name: (c.middle_name as string | null) ?? null,
      suffix: (c.suffix as string | null) ?? null,
      contact_number: c.contact_number as string,
      relationship: c.relationship as string,
    })),
    qrHistory: (qrRes.data ?? []).map((q) => ({
      id: q.id as string,
      tokenPrefix: q.token_prefix as string,
      status: q.status as string,
      issuedAt: q.issued_at as string,
      revokedAt: (q.revoked_at as string | null) ?? null,
      revocationReason: (q.revocation_reason as string | null) ?? null,
    })),
    activeQrCard: null,
    guests: (visitsRes.data ?? []).map((v) => {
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
        purposeOfVisit: v.purpose_of_visit as string,
        expectedVisitDate: v.expected_visit_date as string,
        visitStatus: v.visit_status as string,
      };
    }),
    logs: (logsRes.data ?? []).map((l) => ({
      id: l.id as string,
      checkInAt: l.check_in_at as string,
      checkOutAt: (l.check_out_at as string | null) ?? null,
      checkInLocation: l.snapshot_check_in_location as string,
      checkOutLocation: (l.snapshot_check_out_location as string | null) ?? null,
      durationMinutes: (l.duration_minutes as number | null) ?? null,
      entryStatus: l.entry_status as string,
    })),
    historyLogs: (histRes.data ?? []).map((h) => ({
      id: h.id as string,
      originalRecordId: h.original_record_id as string,
      checkInAt: h.check_in_at as string,
      checkOutAt: h.check_out_at as string,
      checkInLocation: h.check_in_location as string,
      checkOutLocation: h.check_out_location as string,
      durationMinutes: h.duration_minutes as number,
      originalExportCode: h.original_export_code as string,
    })),
  };
}
