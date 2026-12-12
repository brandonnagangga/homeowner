import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { evaluateReferenceDistance } from "@/lib/geo";
import { hashToken } from "@/lib/qr";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  formatPersonFullName,
  ServiceError,
} from "@/services/property.service";
import type { CheckInOutInput } from "@/validations/location";

export interface CheckInOutResult {
  message: string;
  personType: "Resident" | "Guest";
  personName: string;
  buildingNo: string;
  unitNo: string;
  hostResidentName?: string;
  action: "check_in" | "check_out";
  locationName: string;
  recordedAt: string;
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

export async function processCheckInOrOut(
  input: CheckInOutInput,
  actorEmail: string,
): Promise<CheckInOutResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = nowIso.slice(0, 10);

  if (input.mode === "staff_manual" && !input.manualReason?.trim()) {
    throw new ServiceError(
      "Enter a reason for a manual transaction.",
      400,
    );
  }

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const location = store.locations.find((l) => l.id === input.locationId);
    if (!location || location.status !== "active") {
      throw new ServiceError("Selected location is disabled or not found.", 400);
    }

    if (
      location.allowed_transaction_type !== "both" &&
      location.allowed_transaction_type !== input.action
    ) {
      throw new ServiceError(
        `This location does not allow ${input.action.replace("_", " ")} transactions.`,
        400,
      );
    }

    // Non-restrictive distance monitoring: calculate distance in km, never reject by distance
    const geo = evaluateReferenceDistance(input.coordinates ?? null, {
      latitude: location.latitude,
      longitude: location.longitude,
    });

    // Resolve target resident or guest visit
    let residentId: string | null = input.manualResidentId ?? null;
    let guestVisitId: string | null = input.manualGuestVisitId ?? null;

    if (input.mode !== "staff_manual") {
      if (!input.qrToken?.trim()) {
        throw new ServiceError("This QR pass is invalid.", 400);
      }
      const tokenHash = hashToken(input.qrToken);
      const resQr = store.residentQrCodes.find(
        (q) => q.token_hash === tokenHash,
      );
      const guestQr = store.guestQrCodes.find((q) => q.token_hash === tokenHash);

      if (resQr) {
        if (resQr.status !== "active" && input.action === "check_in") {
          throw new ServiceError("This QR pass is invalid.", 403);
        }
        residentId = resQr.resident_id;
      } else if (guestQr) {
        if (input.action === "check_in") {
          if (guestQr.status !== "active") {
            throw new ServiceError("This QR pass is invalid.", 403);
          }
          if (new Date(guestQr.valid_until).getTime() < now.getTime()) {
            guestQr.status = "expired";
            throw new ServiceError("This QR pass has expired.", 403);
          }
        }
        guestVisitId = guestQr.guest_visit_id;
      } else {
        throw new ServiceError("This QR pass is invalid.", 404);
      }
    }

    // Resident Transaction
    if (residentId) {
      const resident = store.residents.find((r) => r.id === residentId);
      if (!resident) throw new ServiceError("Resident record not found.", 404);
      if (input.action === "check_in" && resident.status !== "active") {
        throw new ServiceError(
          "Inactive residents cannot check in. Ask the staff for assistance.",
          403,
        );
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
          throw new ServiceError("You have already checked in.", 409);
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
          check_in_location_id: location.id,
          snapshot_check_in_location: location.name,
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
          snapshot_reference_location: location.name,
          duration_minutes: null,
          entry_status: "checked_in",
          verification_method: input.mode,
          location_verification_status:
            input.mode === "staff_manual" ? "staff_override" : "verified",
          processed_by: actorEmail,
          manual_reason: input.manualReason || null,
          correction_history: [],
          record_version: 1,
          exported_batch_id: null,
          created_at: nowIso,
          updated_at: nowIso,
        });

        incrementPreviewDailySummary(todayDate, "resident_check_in_count");
        if (input.mode === "staff_manual") {
          store.auditLogs.unshift({
            id: crypto.randomUUID(),
            actor_email: actorEmail,
            action: "Manual Check-In",
            entity_type: "resident",
            entity_id: resident.resident_code,
            reason: input.manualReason || null,
            created_at: nowIso,
          });
        }

        return {
          message: "Check-in successful.",
          personType: "Resident",
          personName: fullName,
          buildingNo,
          unitNo,
          action: "check_in",
          locationName: location.name,
          recordedAt: nowIso,
        };
      }

      // Resident Check-Out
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
      openLog.check_out_location_id = location.id;
      openLog.snapshot_check_out_location = location.name;
      openLog.check_out_latitude = geo.latitude;
      openLog.check_out_longitude = geo.longitude;
      openLog.check_out_distance_km = geo.distanceKm;
      openLog.check_out_accuracy_meters = geo.accuracyMeters;
      openLog.check_out_location_availability = geo.availability;
      openLog.duration_minutes = durationMinutes;
      openLog.entry_status = "checked_out";
      openLog.updated_at = nowIso;

      incrementPreviewDailySummary(todayDate, "resident_check_out_count");
      if (input.mode === "staff_manual") {
        store.auditLogs.unshift({
          id: crypto.randomUUID(),
          actor_email: actorEmail,
          action: "Manual Check-Out",
          entity_type: "resident",
          entity_id: resident.resident_code,
          reason: input.manualReason || null,
          created_at: nowIso,
        });
      }

      return {
        message: "Check-out successful.",
        personType: "Resident",
        personName: fullName,
        buildingNo,
        unitNo,
        action: "check_out",
        locationName: location.name,
        recordedAt: nowIso,
      };
    }

    // Guest Visit Transaction
    if (guestVisitId) {
      const visit = store.guestVisits.find((v) => v.id === guestVisitId);
      if (!visit) throw new ServiceError("Guest visit not found.", 404);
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
          throw new ServiceError("You have already checked in.", 409);
        }
        if (visit.visit_status === "completed") {
          throw new ServiceError("This QR pass is invalid.", 403);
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
          check_in_location_id: location.id,
          snapshot_check_in_location: location.name,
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
          snapshot_reference_location: location.name,
          duration_minutes: null,
          entry_status: "checked_in",
          verification_method: input.mode,
          location_verification_status:
            input.mode === "staff_manual" ? "staff_override" : "verified",
          processed_by: actorEmail,
          manual_reason: input.manualReason || null,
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
          message: "Check-in successful.",
          personType: "Guest",
          personName: guestName,
          buildingNo: visit.snapshot_building_no,
          unitNo: visit.snapshot_unit_no,
          hostResidentName: visit.snapshot_host_name,
          action: "check_in",
          locationName: location.name,
          recordedAt: nowIso,
        };
      }

      // Guest Check-Out (allowed even if pass expired after check-in!)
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
      openLog.check_out_location_id = location.id;
      openLog.snapshot_check_out_location = location.name;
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

      const qr = store.guestQrCodes.find((q) => q.guest_visit_id === visit.id);
      if (qr) qr.status = "used";

      incrementPreviewDailySummary(todayDate, "guest_check_out_count");

      return {
        message: "Check-out successful.",
        personType: "Guest",
        personName: guestName,
        buildingNo: visit.snapshot_building_no,
        unitNo: visit.snapshot_unit_no,
        hostResidentName: visit.snapshot_host_name,
        action: "check_out",
        locationName: location.name,
        recordedAt: nowIso,
      };
    }

    throw new ServiceError("Select a resident, guest visit, or valid QR pass.", 400);
  }

  // Live Supabase PostgreSQL path
  const supabase = await createServerSupabaseClient();
  const { data: location } = await supabase
    .from("locations")
    .select("*")
    .eq("id", input.locationId)
    .eq("status", "active")
    .maybeSingle();

  if (!location) {
    throw new ServiceError("Selected location is disabled or not found.", 400);
  }

  if (
    location.allowed_transaction_type !== "both" &&
    location.allowed_transaction_type !== input.action
  ) {
    throw new ServiceError(
      `This location does not allow ${input.action.replace("_", " ")} transactions.`,
      400,
    );
  }

  // Non-restrictive distance monitoring on live Supabase path
  evaluateReferenceDistance(input.coordinates ?? null, {
    latitude: location.latitude as number,
    longitude: location.longitude as number,
  });

  throw new ServiceError(
    "Live Supabase transaction requires an active QR pass or manual record.",
    400,
  );
}
