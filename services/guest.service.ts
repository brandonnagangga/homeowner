import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { generateSecureToken } from "@/lib/qr";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  formatPersonFullName,
  ServiceError,
} from "@/services/property.service";
import { renderQrDataUrl } from "@/services/resident.service";
import type { RegisterGuestVisitInput } from "@/validations/guest";

export interface GuestVisitListItem {
  id: string;
  visitCode: string;
  guestId: string;
  guestCode: string;
  guestName: string;
  guestMobile: string | null;
  hostResidentId: string;
  hostResidentName: string;
  buildingNo: string;
  unitNo: string;
  purposeOfVisit: string;
  expectedVisitDate: string;
  validFrom: string;
  validUntil: string;
  visitStatus: string;
  qrTokenPreview?: string;
}

export interface GuestQrCardData {
  visitId: string;
  visitCode: string;
  guestName: string;
  hostResidentName: string;
  buildingNo: string;
  unitNo: string;
  purposeOfVisit: string;
  validFrom: string;
  validUntil: string;
  rawToken: string;
  qrDataUrl: string;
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

export async function listGuestVisits(filters?: {
  search?: string;
  status?: string;
}): Promise<GuestVisitListItem[]> {
  const search = filters?.search?.trim().toLowerCase() ?? "";
  const status = filters?.status?.trim() ?? "";

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    return store.guestVisits
      .filter((v) => !status || status === "all" || v.visit_status === status)
      .map((v) => {
        const guest = store.guests.find((g) => g.id === v.guest_id);
        const qr = store.guestQrCodes.find((q) => q.guest_visit_id === v.id);
        return {
          id: v.id,
          visitCode: v.visit_code,
          guestId: v.guest_id,
          guestCode: guest?.guest_code ?? "—",
          guestName: guest ? formatPersonFullName(guest) : "Guest",
          guestMobile: guest?.mobile_number ?? null,
          hostResidentId: v.host_resident_id,
          hostResidentName: v.snapshot_host_name,
          buildingNo: v.snapshot_building_no,
          unitNo: v.snapshot_unit_no,
          purposeOfVisit: v.purpose_of_visit,
          expectedVisitDate: v.expected_visit_date,
          validFrom: v.valid_from,
          validUntil: v.valid_until,
          visitStatus: v.visit_status,
          qrTokenPreview: qr?.raw_token_preview,
        };
      })
      .filter((item) => {
        if (!search) return true;
        const hay =
          `${item.visitCode} ${item.guestName} ${item.hostResidentName} ${item.buildingNo} ${item.unitNo}`.toLowerCase();
        return hay.includes(search);
      })
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom));
  }

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("guest_visits")
    .select(
      "*, guests:guest_id (guest_code, first_name, middle_name, last_name, suffix, mobile_number)",
    )
    .order("created_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("visit_status", status);
  }

  const { data, error } = await query;
  if (error) throw new ServiceError("Unable to load guest visits.", 500);

  return (data ?? [])
    .map((v) => {
      const g = (v as unknown as {
        guests: {
          guest_code: string;
          first_name: string;
          middle_name: string | null;
          last_name: string;
          suffix: string | null;
          mobile_number: string | null;
        } | null;
      }).guests;
      return {
        id: v.id as string,
        visitCode: v.visit_code as string,
        guestId: v.guest_id as string,
        guestCode: g?.guest_code ?? "—",
        guestName: g ? formatPersonFullName(g) : "Guest",
        guestMobile: g?.mobile_number ?? null,
        hostResidentId: v.host_resident_id as string,
        hostResidentName: v.snapshot_host_name as string,
        buildingNo: v.snapshot_building_no as string,
        unitNo: v.snapshot_unit_no as string,
        purposeOfVisit: v.purpose_of_visit as string,
        expectedVisitDate: v.expected_visit_date as string,
        validFrom: v.valid_from as string,
        validUntil: v.valid_until as string,
        visitStatus: v.visit_status as string,
      };
    })
    .filter((item) => {
      if (!search) return true;
      const hay =
        `${item.visitCode} ${item.guestName} ${item.hostResidentName} ${item.buildingNo} ${item.unitNo}`.toLowerCase();
      return hay.includes(search);
    });
}

export async function registerGuestVisit(
  input: RegisterGuestVisitInput,
  actorEmail: string,
): Promise<{ visit: GuestVisitListItem; qrCard: GuestQrCardData }> {
  const validFromDate = new Date();
  const validUntilDate = new Date(
    validFromDate.getTime() + input.validityHours * 60 * 60 * 1000,
  );
  const validFrom = validFromDate.toISOString();
  const validUntil = validUntilDate.toISOString();
  const { rawToken, tokenHash, tokenPrefix } = generateSecureToken("GST");

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const host = store.residents.find(
      (r) => r.id === input.hostResidentId && r.status === "active",
    );
    if (!host) {
      throw new ServiceError(
        "Select an active registered host resident before issuing a guest pass.",
        400,
      );
    }

    const unit = store.units.find((u) => u.id === host.unit_id);
    if (!unit) throw new ServiceError("Host resident unit not found.", 404);
    const building = store.buildings.find((b) => b.id === unit.building_id);
    const hostFullName = formatPersonFullName(host);
    const buildingNo = building?.building_no ?? "—";
    const unitNo = unit.unit_no;

    let guest = input.existingGuestId
      ? store.guests.find((g) => g.id === input.existingGuestId)
      : store.guests.find(
          (g) =>
            g.first_name.toLowerCase() === input.firstName.toLowerCase() &&
            g.last_name.toLowerCase() === input.lastName.toLowerCase(),
        );

    const now = new Date().toISOString();
    if (!guest) {
      store.sequences.guest += 1;
      guest = {
        id: crypto.randomUUID(),
        guest_code: makeCode("GST", store.sequences.guest),
        first_name: input.firstName,
        middle_name: input.middleName || null,
        last_name: input.lastName,
        suffix: input.suffix || null,
        mobile_number: input.mobileNumber || null,
        created_at: now,
        updated_at: now,
      };
      store.guests.push(guest);
    }

    store.sequences.visit += 1;
    const visitRow = {
      id: crypto.randomUUID(),
      visit_code: makeCode("VST", store.sequences.visit),
      guest_id: guest.id,
      host_resident_id: host.id,
      unit_id: unit.id,
      snapshot_host_name: hostFullName,
      snapshot_building_no: buildingNo,
      snapshot_unit_no: unitNo,
      purpose_of_visit: input.purposeOfVisit,
      purpose_notes: input.purposeNotes || null,
      expected_visit_date: input.expectedVisitDate,
      valid_from: validFrom,
      valid_until: validUntil,
      visit_status: "expected" as const,
      created_at: now,
      updated_at: now,
    };
    store.guestVisits.push(visitRow);

    store.guestQrCodes.push({
      id: crypto.randomUUID(),
      guest_visit_id: visitRow.id,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      raw_token_preview: rawToken,
      status: "active",
      valid_from: validFrom,
      valid_until: validUntil,
      issued_at: now,
    });

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Guest Registration",
      entity_type: "guest_visit",
      entity_id: visitRow.visit_code,
      reason: `Host: ${hostFullName}`,
      created_at: now,
    });

    const guestName = formatPersonFullName(guest);
    const qrDataUrl = await renderQrDataUrl(rawToken);

    return {
      visit: {
        id: visitRow.id,
        visitCode: visitRow.visit_code,
        guestId: guest.id,
        guestCode: guest.guest_code,
        guestName,
        guestMobile: guest.mobile_number,
        hostResidentId: host.id,
        hostResidentName: hostFullName,
        buildingNo,
        unitNo,
        purposeOfVisit: visitRow.purpose_of_visit,
        expectedVisitDate: visitRow.expected_visit_date,
        validFrom,
        validUntil,
        visitStatus: visitRow.visit_status,
        qrTokenPreview: rawToken,
      },
      qrCard: {
        visitId: visitRow.id,
        visitCode: visitRow.visit_code,
        guestName,
        hostResidentName: hostFullName,
        buildingNo,
        unitNo,
        purposeOfVisit: visitRow.purpose_of_visit,
        validFrom,
        validUntil,
        rawToken,
        qrDataUrl,
      },
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data: host } = await supabase
    .from("residents")
    .select(
      "id, first_name, middle_name, last_name, suffix, status, unit_id, units:unit_id (unit_no, buildings:building_id (building_no))",
    )
    .eq("id", input.hostResidentId)
    .eq("status", "active")
    .maybeSingle();

  if (!host) {
    throw new ServiceError(
      "Select an active registered host resident before issuing a guest pass.",
      400,
    );
  }

  const unitRel = host.units as unknown as {
    unit_no: string;
    buildings: { building_no: string } | null;
  } | null;

  const hostFullName = formatPersonFullName({
    first_name: host.first_name as string,
    middle_name: (host.middle_name as string | null) ?? null,
    last_name: host.last_name as string,
    suffix: (host.suffix as string | null) ?? null,
  });
  const buildingNo = unitRel?.buildings?.building_no ?? "—";
  const unitNo = unitRel?.unit_no ?? "—";

  const { data: guest, error: guestErr } = await supabase
    .from("guests")
    .insert({
      guest_code: makeCode("GST"),
      first_name: input.firstName,
      middle_name: input.middleName || null,
      last_name: input.lastName,
      suffix: input.suffix || null,
      mobile_number: input.mobileNumber || null,
    })
    .select("*")
    .single();

  if (guestErr || !guest) {
    throw new ServiceError("Unable to register guest.", 500);
  }

  const visitCode = makeCode("VST");
  const { data: visit, error: visitErr } = await supabase
    .from("guest_visits")
    .insert({
      visit_code: visitCode,
      guest_id: guest.id,
      host_resident_id: host.id,
      unit_id: host.unit_id,
      snapshot_host_name: hostFullName,
      snapshot_building_no: buildingNo,
      snapshot_unit_no: unitNo,
      purpose_of_visit: input.purposeOfVisit,
      purpose_notes: input.purposeNotes || null,
      expected_visit_date: input.expectedVisitDate,
      valid_from: validFrom,
      valid_until: validUntil,
      visit_status: "expected",
    })
    .select("*")
    .single();

  if (visitErr || !visit) {
    throw new ServiceError("Unable to save guest visit.", 500);
  }

  await supabase.from("guest_qr_codes").insert({
    guest_visit_id: visit.id,
    token_hash: tokenHash,
    token_prefix: tokenPrefix,
    status: "active",
    valid_from: validFrom,
    valid_until: validUntil,
  });

  await supabase.from("audit_logs").insert({
    actor_email: actorEmail,
    action: "Guest Registration",
    entity_type: "guest_visit",
    entity_id: visitCode,
    reason: `Host: ${hostFullName}`,
  });

  const guestName = formatPersonFullName({
    first_name: guest.first_name as string,
    middle_name: (guest.middle_name as string | null) ?? null,
    last_name: guest.last_name as string,
    suffix: (guest.suffix as string | null) ?? null,
  });

  const qrDataUrl = await renderQrDataUrl(rawToken);

  return {
    visit: {
      id: visit.id as string,
      visitCode,
      guestId: guest.id as string,
      guestCode: guest.guest_code as string,
      guestName,
      guestMobile: (guest.mobile_number as string | null) ?? null,
      hostResidentId: host.id as string,
      hostResidentName: hostFullName,
      buildingNo,
      unitNo,
      purposeOfVisit: input.purposeOfVisit,
      expectedVisitDate: input.expectedVisitDate,
      validFrom,
      validUntil,
      visitStatus: "expected",
    },
    qrCard: {
      visitId: visit.id as string,
      visitCode,
      guestName,
      hostResidentName: hostFullName,
      buildingNo,
      unitNo,
      purposeOfVisit: input.purposeOfVisit,
      validFrom,
      validUntil,
      rawToken,
      qrDataUrl,
    },
  };
}
