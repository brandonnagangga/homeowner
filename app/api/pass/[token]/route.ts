import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { evaluateReferenceDistance, formatDistanceKm } from "@/lib/geo";
import { hashToken } from "@/lib/qr";
import { formatPersonFullName } from "@/services/property.service";

const guestActionSchema = z.object({
  action: z.enum(["check_in", "check_out"]),
  coordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracyMeters: z.number().positive().optional().nullable(),
      timestampMs: z.number().int().positive().optional(),
    })
    .nullable()
    .optional(),
});

function resolveGuestPass(rawToken: string) {
  const store = getPreviewStore();
  const tokenHash = hashToken(rawToken);
  const qr = store.guestQrCodes.find((q) => q.token_hash === tokenHash);
  if (!qr) return null;
  const visit = store.guestVisits.find((v) => v.id === qr.guest_visit_id);
  if (!visit) return null;
  const guest = store.guests.find((g) => g.id === visit.guest_id);
  const host = store.residents.find((r) => r.id === visit.host_resident_id);
  const openLog = store.guestLogs.find(
    (l) =>
      l.guest_visit_id === visit.id &&
      l.entry_status === "checked_in" &&
      l.check_out_at === null,
  );
  const refLoc = store.locations.find((l) => l.status === "active") ?? null;
  return { store, qr, visit, guest, host, openLog, refLoc };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const resolved = resolveGuestPass(token);
  if (!resolved) {
    return NextResponse.json(
      { error: "This QR pass is invalid." },
      { status: 404 },
    );
  }

  const { qr, visit, guest, openLog, refLoc } = resolved;
  const isExpired = new Date(qr.valid_until).getTime() < Date.now();

  // Never expose private homeowner/resident info or reference coordinates publicly
  return NextResponse.json({
    data: {
      visitCode: visit.visit_code,
      guestName: guest ? formatPersonFullName(guest) : "Guest",
      hostResidentName: visit.snapshot_host_name,
      buildingNo: visit.snapshot_building_no,
      unitNo: visit.snapshot_unit_no,
      purposeOfVisit: visit.purpose_of_visit,
      validUntil: qr.valid_until,
      passStatus: isExpired ? "expired" : qr.status,
      entryStatus: openLog ? "checked_in" : "checked_out",
      referenceLocationName: refLoc?.name ?? "Registered Reference Location",
      lastDistanceLabel: openLog
        ? formatDistanceKm(openLog.check_in_distance_km)
        : "Not recorded yet",
    },
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const resolved = resolveGuestPass(token);
  if (!resolved) {
    return NextResponse.json(
      { error: "This QR pass is invalid." },
      { status: 404 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = guestActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid check-in or check-out request." },
      { status: 400 },
    );
  }

  const { store, qr, visit, guest, host, openLog, refLoc } = resolved;
  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = nowIso.slice(0, 10);
  const isExpired = new Date(qr.valid_until).getTime() < now.getTime();
  const refName = refLoc?.name ?? "No reference location configured";

  // Non-restrictive Haversine distance monitoring (never rejects by distance!)
  const geo = evaluateReferenceDistance(
    parsed.data.coordinates ?? null,
    refLoc ? { latitude: refLoc.latitude, longitude: refLoc.longitude } : null,
  );

  if (parsed.data.action === "check_in") {
    if (openLog) {
      return NextResponse.json(
        { error: "You have already checked in." },
        { status: 409 },
      );
    }
    if (visit.visit_status === "completed" || qr.status === "used") {
      return NextResponse.json(
        { error: "This QR pass has already been completed." },
        { status: 403 },
      );
    }
    if (isExpired || qr.status !== "active") {
      qr.status = "expired";
      return NextResponse.json(
        { error: "This QR pass has expired." },
        { status: 403 },
      );
    }

    store.guestLogs.unshift({
      id: crypto.randomUUID(),
      guest_visit_id: visit.id,
      guest_id: visit.guest_id,
      host_resident_id: visit.host_resident_id,
      snapshot_guest_code: guest?.guest_code ?? "—",
      snapshot_guest_name: guest ? formatPersonFullName(guest) : "Guest",
      snapshot_host_resident_code: host?.resident_code ?? "—",
      snapshot_host_resident_name: visit.snapshot_host_name,
      snapshot_building_no: visit.snapshot_building_no,
      snapshot_unit_no: visit.snapshot_unit_no,
      snapshot_purpose_of_visit: visit.purpose_of_visit,
      check_in_at: nowIso,
      check_in_location_id: refLoc?.id ?? null,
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
      verification_method: "self_service_guest_qr",
      location_verification_status:
        geo.availability === "available" ? "verified" : "not_applicable",
      processed_by: null,
      manual_reason: null,
      correction_history: [],
      record_version: 1,
      exported_batch_id: null,
      created_at: nowIso,
      updated_at: nowIso,
    });

    visit.visit_status = "checked_in";
    visit.updated_at = nowIso;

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
    summary.guest_check_in_count += 1;

    return NextResponse.json({
      data: {
        message: "Check-in successful.",
        action: "check_in",
        distanceKm: geo.distanceKm,
        formattedDistance: geo.formattedDistance,
        locationAvailability: geo.availability,
        recordedAt: nowIso,
      },
    });
  }

  // Controlled Check-Out (allowed even if pass expired while guest was inside!)
  if (!openLog) {
    return NextResponse.json(
      { error: "You must check in first." },
      { status: 409 },
    );
  }

  const durationMinutes = Math.max(
    0,
    Math.round((now.getTime() - new Date(openLog.check_in_at).getTime()) / 60000),
  );
  openLog.check_out_at = nowIso;
  openLog.check_out_location_id = refLoc?.id ?? null;
  openLog.snapshot_check_out_location = refName;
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
  qr.status = "used";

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
  summary.guest_check_out_count += 1;

  return NextResponse.json({
    data: {
      message: "Check-out successful.",
      action: "check_out",
      distanceKm: geo.distanceKm,
      formattedDistance: geo.formattedDistance,
      locationAvailability: geo.availability,
      recordedAt: nowIso,
    },
  });
}
