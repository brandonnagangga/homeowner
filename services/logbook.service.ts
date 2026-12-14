import crypto from "node:crypto";
import ExcelJS from "exceljs";
import { isSetupPreviewAllowed } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewExportBatchRow,
  type PreviewGuestLogRow,
  type PreviewHistoricalGuestLogRow,
  type PreviewHistoricalResidentLogRow,
  type PreviewImportBatchRow,
  type PreviewResidentLogRow,
} from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { PRESENCE_RADIUS_METERS } from "@/lib/geofence";
import { residentAccountType, type ResidentAccountType } from "@/lib/occupancy";
import {
  addValleyViewCoverSheet,
  styleDataWorksheet,
} from "@/lib/excel-branding";
import {
  sanitizeSpreadsheetCell,
  signExportManifest,
  verifyExportManifest,
} from "@/lib/export-security";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/property.service";
import { uuidSchema } from "@/validations/common";

type ResidentLogWithPersonType<T> = T & { personType: ResidentAccountType | null };

export interface LogbookOverviewData {
  residentLogs: ResidentLogWithPersonType<PreviewResidentLogRow>[];
  guestLogs: PreviewGuestLogRow[];
  historicalResidentLogs: ResidentLogWithPersonType<PreviewHistoricalResidentLogRow>[];
  historicalGuestLogs: PreviewHistoricalGuestLogRow[];
  exportBatches: PreviewExportBatchRow[];
  importBatches: PreviewImportBatchRow[];
  referenceRadiusMeters: number;
}

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

function withPersonType<T>(log: T, relationship: string | null | undefined): ResidentLogWithPersonType<T> {
  return { ...log, personType: relationship?.trim() ? residentAccountType(relationship) : null };
}

export async function getLogbookOverview(): Promise<LogbookOverviewData> {
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const relationshipById = new Map(store.residents.map((row) => [row.id, row.relationship_to_owner]));
    const relationshipByCode = new Map(store.residents.map((row) => [row.resident_code, row.relationship_to_owner]));
    return {
      residentLogs: store.residentLogs.map((log) => withPersonType(log, relationshipById.get(log.resident_id))),
      guestLogs: [...store.guestLogs],
      historicalResidentLogs: store.historicalResidentLogs.map((log) => withPersonType(log, relationshipByCode.get(log.original_resident_code))),
      historicalGuestLogs: [...store.historicalGuestLogs],
      exportBatches: [...store.exportBatches],
      importBatches: [...store.importBatches],
      referenceRadiusMeters: PRESENCE_RADIUS_METERS,
    };
  }

  const supabase = await createServerSupabaseClient();
  const [resLogs, gLogs, histRes, histGuest, expBatches, impBatches] =
    await Promise.all([
      supabase
        .from("resident_logs")
        .select("*, residents(relationship_to_owner)")
        .order("check_in_at", { ascending: false })
        .limit(200),
      supabase
        .from("guest_logs")
        .select("*")
        .order("check_in_at", { ascending: false })
        .limit(200),
      supabase
        .from("historical_resident_logs")
        .select("*")
        .order("check_in_at", { ascending: false })
        .limit(200),
      supabase
        .from("historical_guest_logs")
        .select("*")
        .order("check_in_at", { ascending: false })
        .limit(200),
      supabase
        .from("export_batches")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("import_batches")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  const historicalRows = (histRes.data ?? []) as PreviewHistoricalResidentLogRow[];
  const historicalCodes = [...new Set(historicalRows.map((row) => row.original_resident_code))];
  const relationshipByCode = new Map<string, string>();
  if (historicalCodes.length) {
    const { data: matchedResidents } = await supabase.from("residents")
      .select("resident_code, relationship_to_owner").in("resident_code", historicalCodes);
    for (const row of matchedResidents ?? []) {
      relationshipByCode.set(row.resident_code, row.relationship_to_owner);
    }
  }

  return {
    residentLogs: (resLogs.data ?? []).map(({ residents, ...log }) => {
      const resident = Array.isArray(residents) ? residents[0] : residents;
      return withPersonType(log as PreviewResidentLogRow, resident?.relationship_to_owner);
    }),
    guestLogs: (gLogs.data ?? []) as PreviewGuestLogRow[],
    historicalResidentLogs: historicalRows.map((log) => withPersonType(log, relationshipByCode.get(log.original_resident_code))),
    historicalGuestLogs: (histGuest.data ??
      []) as PreviewHistoricalGuestLogRow[],
    exportBatches: (expBatches.data ?? []) as PreviewExportBatchRow[],
    importBatches: (impBatches.data ?? []) as PreviewImportBatchRow[],
    referenceRadiusMeters: PRESENCE_RADIUS_METERS,
  };
}

export async function generateWeeklyExcelExport(params: {
  startDate: string;
  endDate: string;
  scope: "resident" | "guest" | "both";
  actorEmail: string;
}): Promise<{
  batchId: string;
  exportCode: string;
  fileName: string;
  buffer: Buffer;
  residentCount: number;
  guestCount: number;
}> {
  const { startDate, endDate, scope, actorEmail } = params;
  const startIso = `${startDate}T00:00:00.000Z`;
  const endIso = `${endDate}T23:59:59.999Z`;

  const overview = await getLogbookOverview();

  // Only completed logs (checked_out with non-null check_out_at) are eligible
  const eligibleResidentLogs =
    scope === "guest"
      ? []
      : overview.residentLogs.filter(
          (l) =>
            l.entry_status === "checked_out" &&
            l.check_out_at !== null &&
            l.check_in_at >= startIso &&
            l.check_in_at <= endIso,
        );

  const eligibleGuestLogs =
    scope === "resident"
      ? []
      : overview.guestLogs.filter(
          (l) =>
            l.entry_status === "checked_out" &&
            l.check_out_at !== null &&
            l.check_in_at >= startIso &&
            l.check_in_at <= endIso,
        );

  let exportCode: string;
  let associationIdentifier = "ASSOC-001";

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    store.sequences.exportBatch += 1;
    exportCode = `EXP-${startDate.replaceAll("-", "")}-${String(store.sequences.exportBatch).padStart(3, "0")}`;
    associationIdentifier = String(
      store.settings.association_identifier ?? "ASSOC-001",
    );
  } else {
    const supabase = await createServerSupabaseClient();
    const { data: settingRow } = await supabase
      .from("settings")
      .select("setting_value")
      .eq("setting_key", "association_identifier")
      .maybeSingle();
    if (settingRow?.setting_value) {
      associationIdentifier = String(settingRow.setting_value).replace(
        /^"|"$/g,
        "",
      );
    }
    exportCode = `EXP-${startDate.replaceAll("-", "")}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  }
  const formatVersion = "1.0";
  const fileName = `Resident-Guest-Logs_${startDate}_to_${endDate}.xlsx`;
  const exportDate = new Date().toISOString();

  // Compute HMAC-signed manifest covering record IDs + timestamps
  const canonicalPayload = JSON.stringify({
    exportCode,
    formatVersion,
    associationIdentifier,
    residentRecords: eligibleResidentLogs.map((r) => [
      r.id,
      r.snapshot_resident_code,
      r.check_in_at,
      r.check_out_at,
    ]),
    guestRecords: eligibleGuestLogs.map((g) => [
      g.id,
      g.guest_visit_id,
      g.check_in_at,
      g.check_out_at,
    ]),
  });
  const manifestHash = signExportManifest(canonicalPayload);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Valley View Township Portal";
  workbook.created = new Date();

  // Branded Cover Sheet with Valley View Township Logo & Green Theme
  addValleyViewCoverSheet(workbook, {
    title: "Weekly Logbook Export",
    subtitle: `Period: ${startDate} to ${endDate} · Scope: ${scope.toUpperCase()}`,
    summaryRows: [
      { label: "Export Code", value: exportCode },
      { label: "Association", value: associationIdentifier },
      { label: "Date Range", value: `${startDate} to ${endDate}` },
      { label: "Resident Records", value: eligibleResidentLogs.length },
      { label: "Guest Records", value: eligibleGuestLogs.length },
      {
        label: "Total Exported Logs",
        value: eligibleResidentLogs.length + eligibleGuestLogs.length,
      },
      { label: "Exported By", value: actorEmail },
    ],
  });

  // Worksheet 1: Export Information (kept row-1 header intact for HMAC import compatibility)
  const infoSheet = workbook.addWorksheet("Export Information");
  infoSheet.columns = [
    { header: "Field", key: "field", width: 28 },
    { header: "Value", key: "value", width: 64 },
  ];
  infoSheet.addRows([
    { field: "Export ID", value: exportCode },
    { field: "Export Date", value: exportDate },
    { field: "Start Date", value: startDate },
    { field: "End Date", value: endDate },
    { field: "Export Format Version", value: formatVersion },
    { field: "Association Identifier", value: associationIdentifier },
    { field: "Resident Record Count", value: eligibleResidentLogs.length },
    { field: "Guest Record Count", value: eligibleGuestLogs.length },
    { field: "Exported By", value: sanitizeSpreadsheetCell(actorEmail) },
    { field: "Data Integrity Signature", value: manifestHash },
  ]);
  styleDataWorksheet(infoSheet);

  // Load accompanying pets summary for exported resident logs
  const petsByLogId = new Map<string, string>();
  if (eligibleResidentLogs.length > 0 && (scope === "resident" || scope === "both")) {
    const logIds = eligibleResidentLogs.map((r) => r.id);
    if (isPreviewModeActive()) {
      const store = getPreviewStore();
      const grouped = new Map<string, string[]>();
      for (const lp of store.residentLogPets) {
        if (!logIds.includes(lp.resident_log_id)) continue;
        const list = grouped.get(lp.resident_log_id) ?? [];
        const label = `${lp.snapshot_pet_name} (${lp.snapshot_pet_type}) [${lp.event_type === "check_in" ? "In" : "Out"}]`;
        if (!list.includes(label)) list.push(label);
        grouped.set(lp.resident_log_id, list);
      }
      for (const [lid, list] of grouped.entries()) {
        petsByLogId.set(lid, list.join(", "));
      }
    } else {
      const supabase = await createServerSupabaseClient();
      const { data: petRows } = await supabase
        .from("resident_log_pets")
        .select("resident_log_id, event_type, snapshot_pet_name, snapshot_pet_type")
        .in("resident_log_id", logIds);
      const grouped = new Map<string, string[]>();
      for (const lp of petRows ?? []) {
        const lid = String(lp.resident_log_id);
        const list = grouped.get(lid) ?? [];
        const label = `${String(lp.snapshot_pet_name)} (${String(lp.snapshot_pet_type)}) [${lp.event_type === "check_in" ? "In" : "Out"}]`;
        if (!list.includes(label)) list.push(label);
        grouped.set(lid, list);
      }
      for (const [lid, list] of grouped.entries()) {
        petsByLogId.set(lid, list.join(", "));
      }
    }
  }

  // Worksheet 2: Resident Logs
  if (scope === "resident" || scope === "both") {
    const resSheet = workbook.addWorksheet("Resident Logs");
    resSheet.columns = [
      { header: "Original Record ID", key: "id", width: 38 },
      { header: "Resident ID", key: "residentCode", width: 16 },
      { header: "Resident Full Name", key: "residentName", width: 26 },
      { header: "Building No.", key: "buildingNo", width: 14 },
      { header: "Unit No.", key: "unitNo", width: 12 },
      { header: "Check-In Timestamp", key: "checkInAt", width: 26 },
      { header: "Check-In Location", key: "checkInLoc", width: 22 },
      { header: "Check-Out Timestamp", key: "checkOutAt", width: 26 },
      { header: "Check-Out Location", key: "checkOutLoc", width: 22 },
      { header: "Duration (Minutes)", key: "duration", width: 18 },
      { header: "Status", key: "status", width: 14 },
      { header: "Verification Method", key: "method", width: 22 },
      { header: "Reference Location", key: "refLoc", width: 24 },
      { header: "Check-In Distance (km)", key: "inDistKm", width: 20 },
      { header: "Check-In Availability", key: "inAvail", width: 18 },
      { header: "Check-In Latitude", key: "inLat", width: 16 },
      { header: "Check-In Longitude", key: "inLng", width: 16 },
      { header: "Check-In Accuracy (m)", key: "inAcc", width: 18 },
      { header: "Check-Out Distance (km)", key: "outDistKm", width: 20 },
      { header: "Check-Out Availability", key: "outAvail", width: 18 },
      { header: "Check-Out Latitude", key: "outLat", width: 16 },
      { header: "Check-Out Longitude", key: "outLng", width: 16 },
      { header: "Check-Out Accuracy (m)", key: "outAcc", width: 18 },
      { header: "Recording Method", key: "recordingMethod", width: 18 },
      { header: "Guard Name", key: "guardName", width: 22 },
      { header: "Check-In Group ID", key: "checkInGroupId", width: 38 },
      { header: "Check-Out Group ID", key: "checkOutGroupId", width: 38 },
      { header: "Check-In Transport", key: "checkInTransport", width: 22 },
      { header: "Check-In Vehicle", key: "checkInVehicle", width: 28 },
      { header: "Check-Out Transport", key: "checkOutTransport", width: 22 },
      { header: "Check-Out Vehicle", key: "checkOutVehicle", width: 28 },
      { header: "Accompanying Pets", key: "accompanyingPets", width: 32 },
      { header: "Check-In Device ID", key: "inDeviceId", width: 38 },
      { header: "Check-Out Device ID", key: "outDeviceId", width: 38 },
      { header: "Check-Out Method", key: "outMethod", width: 22 },
      { header: "Check-Out Recorded By", key: "outActor", width: 26 },
    ];
    for (const r of eligibleResidentLogs) {
      const checkInVehicleSummary = r.snapshot_check_in_vehicle_name
        ? [
            r.snapshot_check_in_vehicle_name,
            r.snapshot_check_in_plate_number,
          ]
            .filter(Boolean)
            .join(" — ")
        : "";
      const checkOutVehicleSummary = r.snapshot_check_out_vehicle_name
        ? [
            r.snapshot_check_out_vehicle_name,
            r.snapshot_check_out_plate_number,
          ]
            .filter(Boolean)
            .join(" — ")
        : "";
      const checkInTransportText =
        r.check_in_transport_mode === "other" && r.check_in_transport_other
          ? `Other: ${r.check_in_transport_other}`
          : (r.check_in_transport_mode ?? "");
      const checkOutTransportText =
        r.check_out_transport_mode === "other" && r.check_out_transport_other
          ? `Other: ${r.check_out_transport_other}`
          : (r.check_out_transport_mode ?? "");

      resSheet.addRow({
        id: r.id,
        residentCode: sanitizeSpreadsheetCell(r.snapshot_resident_code),
        residentName: sanitizeSpreadsheetCell(r.snapshot_resident_name),
        buildingNo: sanitizeSpreadsheetCell(r.snapshot_building_no),
        unitNo: sanitizeSpreadsheetCell(r.snapshot_unit_no),
        checkInAt: r.check_in_at,
        checkInLoc: sanitizeSpreadsheetCell(r.snapshot_check_in_location),
        checkOutAt: r.check_out_at ?? "",
        checkOutLoc: sanitizeSpreadsheetCell(r.snapshot_check_out_location ?? ""),
        duration: r.duration_minutes ?? 0,
        status: "Checked Out",
        method: r.verification_method,
        refLoc: sanitizeSpreadsheetCell(
          r.snapshot_reference_location ?? r.snapshot_check_in_location,
        ),
        inDistKm:
          r.check_in_distance_km !== null ? r.check_in_distance_km : "",
        inAvail: r.check_in_location_availability,
        inLat: r.check_in_latitude ?? "",
        inLng: r.check_in_longitude ?? "",
        inAcc: r.check_in_accuracy_meters ?? "",
        outDistKm:
          r.check_out_distance_km !== null ? r.check_out_distance_km : "",
        outAvail: r.check_out_location_availability ?? "unavailable",
        outLat: r.check_out_latitude ?? "",
        outLng: r.check_out_longitude ?? "",
        outAcc: r.check_out_accuracy_meters ?? "",
        recordingMethod:
          r.recording_method === "guard_assisted"
            ? "Guard-Assisted"
            : "Self-Service",
        guardName: sanitizeSpreadsheetCell(r.recorded_by_name ?? ""),
        inDeviceId: r.check_in_device_id ?? "",
        outDeviceId: r.check_out_device_id ?? "",
        outMethod: r.check_out_recording_method ?? "",
        outActor: sanitizeSpreadsheetCell(r.check_out_recorded_by_name ?? ""),
        checkInGroupId: r.check_in_group_id ?? "",
        checkOutGroupId: r.check_out_group_id ?? "",
        checkInTransport: sanitizeSpreadsheetCell(checkInTransportText),
        checkInVehicle: sanitizeSpreadsheetCell(checkInVehicleSummary),
        checkOutTransport: sanitizeSpreadsheetCell(checkOutTransportText),
        checkOutVehicle: sanitizeSpreadsheetCell(checkOutVehicleSummary),
        accompanyingPets: sanitizeSpreadsheetCell(petsByLogId.get(r.id) ?? ""),
      });
    }
    styleDataWorksheet(resSheet);
  }

  // Worksheet 3: Guest Logs
  if (scope === "guest" || scope === "both") {
    const guestSheet = workbook.addWorksheet("Guest Logs");
    guestSheet.columns = [
      { header: "Original Record ID", key: "id", width: 38 },
      { header: "Guest ID", key: "guestCode", width: 16 },
      { header: "Guest Full Name", key: "guestName", width: 26 },
      { header: "Guest Visit ID", key: "visitId", width: 38 },
      { header: "Host Resident ID", key: "hostCode", width: 16 },
      { header: "Host Resident Full Name", key: "hostName", width: 26 },
      { header: "Building No.", key: "buildingNo", width: 14 },
      { header: "Unit No.", key: "unitNo", width: 12 },
      { header: "Purpose of Visit", key: "purpose", width: 22 },
      { header: "Check-In Timestamp", key: "checkInAt", width: 26 },
      { header: "Check-In Location", key: "checkInLoc", width: 22 },
      { header: "Check-Out Timestamp", key: "checkOutAt", width: 26 },
      { header: "Check-Out Location", key: "checkOutLoc", width: 22 },
      { header: "Duration (Minutes)", key: "duration", width: 18 },
      { header: "Status", key: "status", width: 14 },
      { header: "Verification Method", key: "method", width: 22 },
      { header: "Reference Location", key: "refLoc", width: 24 },
      { header: "Check-In Distance (km)", key: "inDistKm", width: 20 },
      { header: "Check-In Availability", key: "inAvail", width: 18 },
      { header: "Check-In Latitude", key: "inLat", width: 16 },
      { header: "Check-In Longitude", key: "inLng", width: 16 },
      { header: "Check-In Accuracy (m)", key: "inAcc", width: 18 },
      { header: "Check-Out Distance (km)", key: "outDistKm", width: 20 },
      { header: "Check-Out Availability", key: "outAvail", width: 18 },
      { header: "Check-Out Latitude", key: "outLat", width: 16 },
      { header: "Check-Out Longitude", key: "outLng", width: 16 },
      { header: "Check-Out Accuracy (m)", key: "outAcc", width: 18 },
      { header: "Recording Method", key: "recordingMethod", width: 18 },
      { header: "Guard Name", key: "guardName", width: 22 },
      { header: "Check-In Device ID", key: "inDeviceId", width: 38 },
      { header: "Check-Out Device ID", key: "outDeviceId", width: 38 },
      { header: "Check-Out Method", key: "outMethod", width: 22 },
      { header: "Check-Out Recorded By", key: "outActor", width: 26 },
    ];
    for (const g of eligibleGuestLogs) {
      guestSheet.addRow({
        id: g.id,
        guestCode: sanitizeSpreadsheetCell(g.snapshot_guest_code),
        guestName: sanitizeSpreadsheetCell(g.snapshot_guest_name),
        visitId: g.guest_visit_id,
        hostCode: sanitizeSpreadsheetCell(g.snapshot_host_resident_code),
        hostName: sanitizeSpreadsheetCell(g.snapshot_host_resident_name),
        buildingNo: sanitizeSpreadsheetCell(g.snapshot_building_no),
        unitNo: sanitizeSpreadsheetCell(g.snapshot_unit_no),
        purpose: sanitizeSpreadsheetCell(g.snapshot_purpose_of_visit),
        checkInAt: g.check_in_at,
        checkInLoc: sanitizeSpreadsheetCell(g.snapshot_check_in_location),
        checkOutAt: g.check_out_at ?? "",
        checkOutLoc: sanitizeSpreadsheetCell(g.snapshot_check_out_location ?? ""),
        duration: g.duration_minutes ?? 0,
        status: "Checked Out",
        method: g.verification_method,
        refLoc: sanitizeSpreadsheetCell(
          g.snapshot_reference_location ?? g.snapshot_check_in_location,
        ),
        inDistKm:
          g.check_in_distance_km !== null ? g.check_in_distance_km : "",
        inAvail: g.check_in_location_availability,
        inLat: g.check_in_latitude ?? "",
        inLng: g.check_in_longitude ?? "",
        inAcc: g.check_in_accuracy_meters ?? "",
        outDistKm:
          g.check_out_distance_km !== null ? g.check_out_distance_km : "",
        outAvail: g.check_out_location_availability ?? "unavailable",
        outLat: g.check_out_latitude ?? "",
        outLng: g.check_out_longitude ?? "",
        outAcc: g.check_out_accuracy_meters ?? "",
        recordingMethod:
          g.recording_method === "guard_assisted"
            ? "Guard-Assisted"
            : "Self-Service",
        guardName: sanitizeSpreadsheetCell(g.recorded_by_name ?? ""),
        inDeviceId: g.check_in_device_id ?? "",
        outDeviceId: g.check_out_device_id ?? "",
        outMethod: g.check_out_recording_method ?? "",
        outActor: sanitizeSpreadsheetCell(g.check_out_recorded_by_name ?? ""),
      });
    }
    styleDataWorksheet(guestSheet);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const batchId = crypto.randomUUID();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    store.exportBatches.unshift({
      id: batchId,
      export_code: exportCode,
      start_date: startDate,
      end_date: endDate,
      scope,
      file_format: "xlsx",
      file_name: fileName,
      format_version: formatVersion,
      association_identifier: associationIdentifier,
      resident_record_count: eligibleResidentLogs.length,
      guest_record_count: eligibleGuestLogs.length,
      deleted_record_count: 0,
      manifest_hash: manifestHash,
      eligible_resident_log_ids: eligibleResidentLogs.map((r) => ({
        id: r.id,
        version: r.record_version,
      })),
      eligible_guest_log_ids: eligibleGuestLogs.map((g) => ({
        id: g.id,
        version: g.record_version,
      })),
      status: "exported",
      exported_by: actorEmail,
      deleted_by: null,
      deleted_at: null,
      created_at: exportDate,
    });

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Weekly Export",
      entity_type: "export_batch",
      entity_id: exportCode,
      reason: `Exported ${eligibleResidentLogs.length} resident and ${eligibleGuestLogs.length} guest completed logs`,
      created_at: exportDate,
    });
  } else {
    const supabase = await createServerSupabaseClient();
    const { error: batchErr } = await supabase.from("export_batches").insert({
      id: batchId,
      export_code: exportCode,
      start_date: startDate,
      end_date: endDate,
      scope,
      file_format: "xlsx",
      file_name: fileName,
      format_version: formatVersion,
      association_identifier: associationIdentifier,
      resident_record_count: eligibleResidentLogs.length,
      guest_record_count: eligibleGuestLogs.length,
      manifest_hash: manifestHash,
      status: "exported",
    });

    if (batchErr) {
      throw new ServiceError("Unable to record export batch.", 500);
    }

    // Tag eligible completed logs with exported_batch_id so Export & Delete only deletes these exact rows
    const resIds = eligibleResidentLogs.map((r) => r.id);
    if (resIds.length > 0) {
      await supabase
        .from("resident_logs")
        .update({ exported_batch_id: batchId })
        .in("id", resIds)
        .eq("entry_status", "checked_out")
        .not("check_out_at", "is", null);
    }

    const guestIds = eligibleGuestLogs.map((g) => g.id);
    if (guestIds.length > 0) {
      await supabase
        .from("guest_logs")
        .update({ exported_batch_id: batchId })
        .in("id", guestIds)
        .eq("entry_status", "checked_out")
        .not("check_out_at", "is", null);
    }

    await supabase.from("audit_logs").insert({
      actor_email: actorEmail,
      action: "Weekly Export",
      entity_type: "export_batch",
      entity_id: exportCode,
      reason: `Exported ${eligibleResidentLogs.length} resident and ${eligibleGuestLogs.length} guest completed logs`,
    });
  }

  return {
    batchId,
    exportCode,
    fileName,
    buffer,
    residentCount: eligibleResidentLogs.length,
    guestCount: eligibleGuestLogs.length,
  };
}

export async function deleteExportedBatchLogs(
  batchId: string,
  actorEmail: string,
): Promise<{ deletedCount: number; exportCode: string }> {
  if (!isPreviewModeActive()) {
    const supabase = await createServerSupabaseClient();
    const { data: batch } = await supabase
      .from("export_batches")
      .select("id, export_code, status")
      .eq("id", batchId)
      .maybeSingle();

    if (!batch) {
      throw new ServiceError("Export batch not found.", 404);
    }
    if (batch.status === "deleted") {
      throw new ServiceError(
        "Records for this export batch were already deleted.",
        409,
      );
    }

    // Delete ONLY completed logs tagged with this export batch; never touch open entries or master records
    const [{ data: deletedRes, error: resErr }, { data: deletedGuest, error: guestErr }] =
      await Promise.all([
        supabase
          .from("resident_logs")
          .delete()
          .eq("exported_batch_id", batchId)
          .eq("entry_status", "checked_out")
          .not("check_out_at", "is", null)
          .select("id"),
        supabase
          .from("guest_logs")
          .delete()
          .eq("exported_batch_id", batchId)
          .eq("entry_status", "checked_out")
          .not("check_out_at", "is", null)
          .select("id"),
      ]);

    if (resErr || guestErr) {
      throw new ServiceError("Unable to delete exported logs.", 500);
    }

    const deletedCount = (deletedRes?.length ?? 0) + (deletedGuest?.length ?? 0);
    const nowIso = new Date().toISOString();

    await supabase
      .from("export_batches")
      .update({
        status: "deleted",
        deleted_record_count: deletedCount,
        deleted_at: nowIso,
      })
      .eq("id", batchId);

    await supabase.from("audit_logs").insert({
      actor_email: actorEmail,
      action: "Exported Logs Deleted",
      entity_type: "export_batch",
      entity_id: String(batch.export_code),
      reason: `Deleted ${deletedCount} completed logs after verified export`,
    });

    return { deletedCount, exportCode: String(batch.export_code) };
  }

  const store = getPreviewStore();
  const batch = store.exportBatches.find((b) => b.id === batchId);
  if (!batch) throw new ServiceError("Export batch not found.", 404);
  if (batch.status === "deleted") {
    throw new ServiceError(
      "Records for this export batch were already deleted.",
      409,
    );
  }

  const resVersionMap = new Map(
    batch.eligible_resident_log_ids.map((item) => [item.id, item.version]),
  );
  const guestVersionMap = new Map(
    batch.eligible_guest_log_ids.map((item) => [item.id, item.version]),
  );

  let deletedCount = 0;

  // Never delete open records or records whose version changed after export
  store.residentLogs = store.residentLogs.filter((log) => {
    const expectedVersion = resVersionMap.get(log.id);
    if (
      expectedVersion !== undefined &&
      log.entry_status === "checked_out" &&
      log.check_out_at !== null &&
      log.record_version === expectedVersion
    ) {
      deletedCount += 1;
      return false;
    }
    return true;
  });

  store.guestLogs = store.guestLogs.filter((log) => {
    const expectedVersion = guestVersionMap.get(log.id);
    if (
      expectedVersion !== undefined &&
      log.entry_status === "checked_out" &&
      log.check_out_at !== null &&
      log.record_version === expectedVersion
    ) {
      deletedCount += 1;
      return false;
    }
    return true;
  });

  const nowIso = new Date().toISOString();
  batch.deleted_record_count = deletedCount;
  batch.deleted_by = actorEmail;
  batch.deleted_at = nowIso;
  batch.status = "deleted";

  store.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_email: actorEmail,
    action: "Log Deletion",
    entity_type: "export_batch",
    entity_id: batch.export_code,
    reason: `Deleted ${deletedCount} completed logs after verified export`,
    created_at: nowIso,
  });

  return { deletedCount, exportCode: batch.export_code };
}

function readRecordingMethod(cell: ExcelJS.CellValue): "self_service" | "guard_assisted" | null {
  const value = String(cell ?? "").trim().toLowerCase().replace("-", "_");
  return value === "self_service" || value === "guard_assisted" ? value : null;
}

function readDeviceId(cell: ExcelJS.CellValue): string | null {
  const result = uuidSchema.safeParse(String(cell ?? "").trim());
  return result.success ? result.data : null;
}

export async function importHistoricalExcelWorkbook(params: {
  fileName: string;
  buffer: Buffer;
  actorEmail: string;
}): Promise<{
  importCode: string;
  originalExportCode: string;
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
}> {
  const { fileName, buffer, actorEmail } = params;
  if (buffer.byteLength > 10 * 1024 * 1024) {
    throw new ServiceError("Excel file exceeds the 10 MB size limit.", 400);
  }

  const workbook = new ExcelJS.Workbook();
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await workbook.xlsx.load(buffer as any);
  } catch {
    throw new ServiceError(
      "Unable to read Excel file. Upload a valid .xlsx export generated by this system.",
      400,
    );
  }

  const infoSheet = workbook.getWorksheet("Export Information");
  if (!infoSheet) {
    throw new ServiceError(
      "Missing Export Information worksheet. Upload an unmodified system export.",
      400,
    );
  }

  const infoMap = new Map<string, string>();
  infoSheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const key = String(row.getCell(1).value ?? "").trim();
    const val = String(row.getCell(2).value ?? "").trim();
    if (key) infoMap.set(key, val);
  });

  const exportCode = infoMap.get("Export ID") ?? "";
  const formatVersion = infoMap.get("Export Format Version") ?? "";
  const associationIdentifier = infoMap.get("Association Identifier") ?? "";
  const signature = infoMap.get("Data Integrity Signature") ?? "";

  let expectedAssoc = "ASSOC-001";
  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    expectedAssoc = String(store.settings.association_identifier ?? "ASSOC-001");
  } else {
    const supabase = await createServerSupabaseClient();
    const { data: settingRow } = await supabase
      .from("settings")
      .select("setting_value")
      .eq("setting_key", "association_identifier")
      .maybeSingle();
    if (settingRow?.setting_value) {
      expectedAssoc = String(settingRow.setting_value).replace(/^"|"$/g, "");
    }
  }

  if (formatVersion !== "1.0") {
    throw new ServiceError("Unsupported export format version.", 400);
  }
  if (associationIdentifier !== expectedAssoc) {
    throw new ServiceError(
      "This export file belongs to a different association.",
      403,
    );
  }

  // Extract rows for signature verification
  const resSheet = workbook.getWorksheet("Resident Logs");
  const guestSheet = workbook.getWorksheet("Guest Logs");

  const toNullableNumber = (val: unknown): number | null => {
    if (val === null || val === undefined || String(val).trim() === "") {
      return null;
    }
    const n = Number(val);
    return Number.isNaN(n) ? null : n;
  };

  const parsedResidentRows: Array<{
    id: string;
    residentCode: string;
    residentName: string;
    buildingNo: string;
    unitNo: string;
    checkInAt: string;
    checkInLoc: string;
    checkOutAt: string;
    checkOutLoc: string;
    duration: number;
    method: string;
    refLoc: string | null;
    inDistKm: number | null;
    inAvail: "available" | "unavailable";
    inLat: number | null;
    inLng: number | null;
    inAcc: number | null;
    outDistKm: number | null;
    outAvail: "available" | "unavailable";
    outLat: number | null;
    outLng: number | null;
    outAcc: number | null;
    checkInGroupId: string | null;
    checkOutGroupId: string | null;
    checkInTransport: string | null;
    checkInVehicle: string | null;
    checkOutTransport: string | null;
    checkOutVehicle: string | null;
    accompanyingPets: string | null;
    inDeviceId: string | null;
    outDeviceId: string | null;
    outMethod: "self_service" | "guard_assisted" | null;
    outActor: string | null;
  }> = [];

  if (resSheet) {
    resSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      parsedResidentRows.push({
        id: String(row.getCell(1).value ?? "").trim(),
        residentCode: String(row.getCell(2).value ?? "").trim(),
        residentName: String(row.getCell(3).value ?? "").trim(),
        buildingNo: String(row.getCell(4).value ?? "").trim(),
        unitNo: String(row.getCell(5).value ?? "").trim(),
        checkInAt: String(row.getCell(6).value ?? "").trim(),
        checkInLoc: String(row.getCell(7).value ?? "").trim(),
        checkOutAt: String(row.getCell(8).value ?? "").trim(),
        checkOutLoc: String(row.getCell(9).value ?? "").trim(),
        duration: Number(row.getCell(10).value ?? 0),
        method: String(row.getCell(12).value ?? "").trim(),
        refLoc: String(row.getCell(13).value ?? "").trim() || null,
        inDistKm: toNullableNumber(row.getCell(14).value),
        inAvail:
          String(row.getCell(15).value ?? "").trim() === "available"
            ? "available"
            : "unavailable",
        inLat: toNullableNumber(row.getCell(16).value),
        inLng: toNullableNumber(row.getCell(17).value),
        inAcc: toNullableNumber(row.getCell(18).value),
        outDistKm: toNullableNumber(row.getCell(19).value),
        outAvail:
          String(row.getCell(20).value ?? "").trim() === "available"
            ? "available"
            : "unavailable",
        outLat: toNullableNumber(row.getCell(21).value),
        outLng: toNullableNumber(row.getCell(22).value),
        outAcc: toNullableNumber(row.getCell(23).value),
        checkInGroupId: String(row.getCell(26).value ?? "").trim() || null,
        checkOutGroupId: String(row.getCell(27).value ?? "").trim() || null,
        checkInTransport: String(row.getCell(28).value ?? "").trim() || null,
        checkInVehicle: String(row.getCell(29).value ?? "").trim() || null,
        checkOutTransport: String(row.getCell(30).value ?? "").trim() || null,
        checkOutVehicle: String(row.getCell(31).value ?? "").trim() || null,
        accompanyingPets: String(row.getCell(32).value ?? "").trim() || null,
        inDeviceId: readDeviceId(row.getCell(33).value),
        outDeviceId: readDeviceId(row.getCell(34).value),
        outMethod: readRecordingMethod(row.getCell(35).value),
        outActor: String(row.getCell(36).value ?? "").trim() || null,
      });
    });
  }

  const parsedGuestRows: Array<{
    id: string;
    guestCode: string;
    guestName: string;
    visitId: string;
    hostCode: string;
    hostName: string;
    buildingNo: string;
    unitNo: string;
    purpose: string;
    checkInAt: string;
    checkInLoc: string;
    checkOutAt: string;
    checkOutLoc: string;
    duration: number;
    method: string;
    refLoc: string | null;
    inDistKm: number | null;
    inAvail: "available" | "unavailable";
    inLat: number | null;
    inLng: number | null;
    inAcc: number | null;
    outDistKm: number | null;
    outAvail: "available" | "unavailable";
    outLat: number | null;
    outLng: number | null;
    outAcc: number | null;
    inDeviceId: string | null;
    outDeviceId: string | null;
    outMethod: "self_service" | "guard_assisted" | null;
    outActor: string | null;
  }> = [];

  if (guestSheet) {
    guestSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      parsedGuestRows.push({
        id: String(row.getCell(1).value ?? "").trim(),
        guestCode: String(row.getCell(2).value ?? "").trim(),
        guestName: String(row.getCell(3).value ?? "").trim(),
        visitId: String(row.getCell(4).value ?? "").trim(),
        hostCode: String(row.getCell(5).value ?? "").trim(),
        hostName: String(row.getCell(6).value ?? "").trim(),
        buildingNo: String(row.getCell(7).value ?? "").trim(),
        unitNo: String(row.getCell(8).value ?? "").trim(),
        purpose: String(row.getCell(9).value ?? "").trim(),
        checkInAt: String(row.getCell(10).value ?? "").trim(),
        checkInLoc: String(row.getCell(11).value ?? "").trim(),
        checkOutAt: String(row.getCell(12).value ?? "").trim(),
        checkOutLoc: String(row.getCell(13).value ?? "").trim(),
        duration: Number(row.getCell(14).value ?? 0),
        method: String(row.getCell(16).value ?? "").trim(),
        refLoc: String(row.getCell(17).value ?? "").trim() || null,
        inDistKm: toNullableNumber(row.getCell(18).value),
        inAvail:
          String(row.getCell(19).value ?? "").trim() === "available"
            ? "available"
            : "unavailable",
        inLat: toNullableNumber(row.getCell(20).value),
        inLng: toNullableNumber(row.getCell(21).value),
        inAcc: toNullableNumber(row.getCell(22).value),
        outDistKm: toNullableNumber(row.getCell(23).value),
        outAvail:
          String(row.getCell(24).value ?? "").trim() === "available"
            ? "available"
            : "unavailable",
        outLat: toNullableNumber(row.getCell(25).value),
        outLng: toNullableNumber(row.getCell(26).value),
        outAcc: toNullableNumber(row.getCell(27).value),
        inDeviceId: readDeviceId(row.getCell(30).value),
        outDeviceId: readDeviceId(row.getCell(31).value),
        outMethod: readRecordingMethod(row.getCell(32).value),
        outActor: String(row.getCell(33).value ?? "").trim() || null,
      });
    });
  }

  const canonicalPayload = JSON.stringify({
    exportCode,
    formatVersion,
    associationIdentifier,
    residentRecords: parsedResidentRows.map((r) => [
      r.id,
      r.residentCode,
      r.checkInAt,
      r.checkOutAt,
    ]),
    guestRecords: parsedGuestRows.map((g) => [
      g.id,
      g.visitId,
      g.checkInAt,
      g.checkOutAt,
    ]),
  });

  if (!signature || !verifyExportManifest(canonicalPayload, signature)) {
    throw new ServiceError(
      "File integrity check failed. Modified or unverified Excel files cannot be imported.",
      400,
    );
  }

  let importedCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  const importBatchId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  if (!isPreviewModeActive()) {
    const supabase = await createServerSupabaseClient();
    const importCode = `IMP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const [
      { data: opResRows },
      { data: histResRows },
      { data: opGuestRows },
      { data: histGuestRows },
      { data: residentLookupRows },
    ] = await Promise.all([
      supabase.from("resident_logs").select("id"),
      supabase.from("historical_resident_logs").select("original_record_id"),
      supabase.from("guest_logs").select("id"),
      supabase.from("historical_guest_logs").select("original_record_id"),
      supabase.from("residents").select("id, resident_code"),
    ]);

    const existingOpResIds = new Set((opResRows ?? []).map((r) => String(r.id)));
    const existingHistResIds = new Set(
      (histResRows ?? []).map((r) => String(r.original_record_id)),
    );
    const existingOpGuestIds = new Set(
      (opGuestRows ?? []).map((g) => String(g.id)),
    );
    const existingHistGuestIds = new Set(
      (histGuestRows ?? []).map((g) => String(g.original_record_id)),
    );
    const residentCodeToId = new Map(
      (residentLookupRows ?? []).map((r) => [
        String(r.resident_code),
        String(r.id),
      ]),
    );

    const resToInsert: Array<Record<string, unknown>> = [];
    for (const r of parsedResidentRows) {
      if (
        !uuidSchema.safeParse(r.id).success ||
        !r.checkInAt ||
        !r.checkOutAt ||
        r.checkOutAt < r.checkInAt
      ) {
        invalidCount += 1;
        continue;
      }
      if (existingOpResIds.has(r.id) || existingHistResIds.has(r.id)) {
        duplicateCount += 1;
        continue;
      }
      existingHistResIds.add(r.id);
      resToInsert.push({
        original_record_id: r.id,
        resident_id: residentCodeToId.get(r.residentCode) ?? null,
        original_resident_code: r.residentCode || "UNKNOWN",
        original_resident_name: r.residentName || "Unknown Resident",
        original_building_no: r.buildingNo || "—",
        original_unit_no: r.unitNo || "—",
        check_in_at: r.checkInAt,
        check_out_at: r.checkOutAt,
        check_in_location: r.checkInLoc || "—",
        check_out_location: r.checkOutLoc || "—",
        check_in_latitude: r.inLat,
        check_in_longitude: r.inLng,
        check_in_distance_km: r.inDistKm,
        check_in_accuracy_meters: r.inAcc,
        check_in_location_availability: r.inAvail,
        check_out_latitude: r.outLat,
        check_out_longitude: r.outLng,
        check_out_distance_km: r.outDistKm,
        check_out_accuracy_meters: r.outAcc,
        check_in_device_id: r.inDeviceId,
        check_out_device_id: r.outDeviceId,
        check_out_recording_method: r.outMethod,
        check_out_recorded_by_name: r.outActor,
        check_out_location_availability: r.outAvail,
        original_reference_location: r.refLoc,
        check_in_group_id: r.checkInGroupId,
        check_out_group_id: r.checkOutGroupId,
        check_in_transport_mode: r.checkInTransport,
        check_in_vehicle_summary: r.checkInVehicle,
        check_out_transport_mode: r.checkOutTransport,
        check_out_vehicle_summary: r.checkOutVehicle,
        accompanying_pets_summary: r.accompanyingPets,
        duration_minutes: Math.max(0, r.duration),
        verification_method: r.method || "self_service",
        original_export_code: exportCode,
        import_batch_id: importBatchId,
      });
    }

    const guestToInsert: Array<Record<string, unknown>> = [];
    for (const g of parsedGuestRows) {
      if (
        !uuidSchema.safeParse(g.id).success ||
        !uuidSchema.safeParse(g.visitId).success ||
        !g.checkInAt ||
        !g.checkOutAt ||
        g.checkOutAt < g.checkInAt
      ) {
        invalidCount += 1;
        continue;
      }
      if (existingOpGuestIds.has(g.id) || existingHistGuestIds.has(g.id)) {
        duplicateCount += 1;
        continue;
      }
      existingHistGuestIds.add(g.id);
      guestToInsert.push({
        original_record_id: g.id,
        guest_id: null,
        host_resident_id: residentCodeToId.get(g.hostCode) ?? null,
        original_guest_code: g.guestCode || "UNKNOWN",
        original_guest_name: g.guestName || "Guest",
        original_guest_visit_id: g.visitId,
        original_host_resident_code: g.hostCode || "UNKNOWN",
        original_host_resident_name: g.hostName || "Unknown Resident",
        original_building_no: g.buildingNo || "—",
        original_unit_no: g.unitNo || "—",
        purpose_of_visit: g.purpose || "Other",
        check_in_at: g.checkInAt,
        check_out_at: g.checkOutAt,
        check_in_location: g.checkInLoc || "—",
        check_out_location: g.checkOutLoc || "—",
        check_in_latitude: g.inLat,
        check_in_longitude: g.inLng,
        check_in_distance_km: g.inDistKm,
        check_in_accuracy_meters: g.inAcc,
        check_in_location_availability: g.inAvail,
        check_out_latitude: g.outLat,
        check_out_longitude: g.outLng,
        check_out_distance_km: g.outDistKm,
        check_out_accuracy_meters: g.outAcc,
        check_in_device_id: g.inDeviceId,
        check_out_device_id: g.outDeviceId,
        check_out_recording_method: g.outMethod,
        check_out_recorded_by_name: g.outActor,
        check_out_location_availability: g.outAvail,
        original_reference_location: g.refLoc,
        duration_minutes: Math.max(0, g.duration),
        verification_method: g.method || "guard_assisted",
        original_export_code: exportCode,
        import_batch_id: importBatchId,
      });
    }

    importedCount = resToInsert.length + guestToInsert.length;

    const { error: batchErr } = await supabase.from("import_batches").insert({
      id: importBatchId,
      import_code: importCode,
      original_export_code: exportCode,
      file_name: fileName,
      imported_record_count: importedCount,
      duplicate_record_count: duplicateCount,
      invalid_record_count: invalidCount,
      removed_record_count: 0,
      status: "imported",
    });

    if (batchErr) {
      throw new ServiceError("Unable to record import batch.", 500);
    }

    if (resToInsert.length > 0) {
      const { error: resInsErr } = await supabase
        .from("historical_resident_logs")
        .insert(resToInsert);
      if (resInsErr) {
        throw new ServiceError("Unable to save imported resident logs.", 500);
      }
    }

    if (guestToInsert.length > 0) {
      const { error: guestInsErr } = await supabase
        .from("historical_guest_logs")
        .insert(guestToInsert);
      if (guestInsErr) {
        throw new ServiceError("Unable to save imported guest logs.", 500);
      }
    }

    await supabase.from("audit_logs").insert({
      actor_email: actorEmail,
      action: "Historical Import",
      entity_type: "import_batch",
      entity_id: importCode,
      reason: `Imported ${importedCount} historical logs (${duplicateCount} duplicates skipped)`,
    });

    return {
      importCode,
      originalExportCode: exportCode,
      importedCount,
      duplicateCount,
      invalidCount,
    };
  }

  const store = getPreviewStore();
  store.sequences.importBatch += 1;
  const importCode = `IMP-${String(store.sequences.importBatch).padStart(4, "0")}`;

  const existingOpResIds = new Set(store.residentLogs.map((l) => l.id));
  const existingHistResIds = new Set(
    store.historicalResidentLogs.map((l) => l.original_record_id),
  );

  for (const r of parsedResidentRows) {
    if (!r.id || !r.checkInAt || !r.checkOutAt || r.checkOutAt < r.checkInAt) {
      invalidCount += 1;
      continue;
    }
    if (existingOpResIds.has(r.id) || existingHistResIds.has(r.id)) {
      duplicateCount += 1;
      continue;
    }
    existingHistResIds.add(r.id);
    store.historicalResidentLogs.unshift({
      id: crypto.randomUUID(),
      original_record_id: r.id,
      resident_id:
        store.residents.find((res) => res.resident_code === r.residentCode)
          ?.id ?? null,
      original_resident_code: r.residentCode,
      original_resident_name: r.residentName,
      original_building_no: r.buildingNo,
      original_unit_no: r.unitNo,
      check_in_at: r.checkInAt,
      check_out_at: r.checkOutAt,
      check_in_location: r.checkInLoc,
      check_out_location: r.checkOutLoc,
      check_in_latitude: r.inLat,
      check_in_longitude: r.inLng,
      check_in_distance_km: r.inDistKm,
      check_in_accuracy_meters: r.inAcc,
      check_in_location_availability: r.inAvail,
      check_out_latitude: r.outLat,
      check_out_longitude: r.outLng,
      check_out_distance_km: r.outDistKm,
      check_out_accuracy_meters: r.outAcc,
      check_in_device_id: r.inDeviceId,
      check_out_device_id: r.outDeviceId,
      check_out_recording_method: r.outMethod,
      check_out_recorded_by_name: r.outActor,
      check_out_location_availability: r.outAvail,
      original_reference_location: r.refLoc,
      check_in_group_id: r.checkInGroupId,
      check_out_group_id: r.checkOutGroupId,
      check_in_transport_mode: r.checkInTransport,
      check_in_vehicle_summary: r.checkInVehicle,
      check_out_transport_mode: r.checkOutTransport,
      check_out_vehicle_summary: r.checkOutVehicle,
      accompanying_pets_summary: r.accompanyingPets,
      duration_minutes: Math.max(0, r.duration),
      verification_method: r.method,
      original_export_code: exportCode,
      import_batch_id: importBatchId,
      imported_at: nowIso,
    });
    importedCount += 1;
  }

  const existingOpGuestIds = new Set(store.guestLogs.map((l) => l.id));
  const existingHistGuestIds = new Set(
    store.historicalGuestLogs.map((l) => l.original_record_id),
  );

  for (const g of parsedGuestRows) {
    if (!g.id || !g.checkInAt || !g.checkOutAt || g.checkOutAt < g.checkInAt) {
      invalidCount += 1;
      continue;
    }
    if (existingOpGuestIds.has(g.id) || existingHistGuestIds.has(g.id)) {
      duplicateCount += 1;
      continue;
    }
    existingHistGuestIds.add(g.id);
    store.historicalGuestLogs.unshift({
      id: crypto.randomUUID(),
      original_record_id: g.id,
      guest_id: null,
      host_resident_id:
        store.residents.find((res) => res.resident_code === g.hostCode)?.id ??
        null,
      original_guest_code: g.guestCode,
      original_guest_name: g.guestName,
      original_guest_visit_id: g.visitId,
      original_host_resident_code: g.hostCode,
      original_host_resident_name: g.hostName,
      original_building_no: g.buildingNo,
      original_unit_no: g.unitNo,
      purpose_of_visit: g.purpose,
      check_in_at: g.checkInAt,
      check_out_at: g.checkOutAt,
      check_in_location: g.checkInLoc,
      check_out_location: g.checkOutLoc,
      check_in_latitude: g.inLat,
      check_in_longitude: g.inLng,
      check_in_distance_km: g.inDistKm,
      check_in_accuracy_meters: g.inAcc,
      check_in_location_availability: g.inAvail,
      check_out_latitude: g.outLat,
      check_out_longitude: g.outLng,
      check_out_distance_km: g.outDistKm,
      check_out_accuracy_meters: g.outAcc,
      check_in_device_id: g.inDeviceId,
      check_out_device_id: g.outDeviceId,
      check_out_recording_method: g.outMethod,
      check_out_recorded_by_name: g.outActor,
      check_out_location_availability: g.outAvail,
      original_reference_location: g.refLoc,
      duration_minutes: Math.max(0, g.duration),
      verification_method: g.method,
      original_export_code: exportCode,
      import_batch_id: importBatchId,
      imported_at: nowIso,
    });
    importedCount += 1;
  }

  store.importBatches.unshift({
    id: importBatchId,
    import_code: importCode,
    original_export_code: exportCode,
    file_name: fileName,
    imported_record_count: importedCount,
    duplicate_record_count: duplicateCount,
    invalid_record_count: invalidCount,
    removed_record_count: 0,
    status: "imported",
    imported_by: actorEmail,
    created_at: nowIso,
  });

  store.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_email: actorEmail,
    action: "Historical Import",
    entity_type: "import_batch",
    entity_id: importCode,
    reason: `Imported ${importedCount} historical logs (${duplicateCount} duplicates skipped)`,
    created_at: nowIso,
  });

  return {
    importCode,
    originalExportCode: exportCode,
    importedCount,
    duplicateCount,
    invalidCount,
  };
}
