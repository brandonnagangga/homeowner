import type {
  BuildingRow,
  EntryStatus,
  GuestVisitStatus,
  HomeownerRow,
  ResidentRow,
  UnitRow,
  VisitPurpose,
} from "@/types/database";

export interface PreviewUnitOwnerRow {
  id: string;
  unit_id: string;
  homeowner_id: string;
  ownership_start_date: string;
  ownership_end_date: string | null;
  is_current: boolean;
  created_at: string;
  updated_at: string;
}

export interface PreviewEmergencyContactRow {
  id: string;
  resident_id: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  suffix: string | null;
  contact_number: string;
  relationship: string;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface PreviewResidentQrRow {
  id: string;
  resident_id: string;
  token_hash: string;
  token_prefix: string;
  raw_token_preview: string;
  status: "active" | "revoked";
  issued_by: string | null;
  issued_at: string;
  revoked_at: string | null;
  revocation_reason: string | null;
}

export interface PreviewGuestRow {
  id: string;
  guest_code: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  mobile_number: string | null;
  created_at: string;
  updated_at: string;
}

export interface PreviewGuestVisitRow {
  id: string;
  visit_code: string;
  guest_id: string;
  host_resident_id: string;
  unit_id: string;
  snapshot_host_name: string;
  snapshot_building_no: string;
  snapshot_unit_no: string;
  purpose_of_visit: VisitPurpose;
  purpose_notes: string | null;
  expected_visit_date: string;
  valid_from: string;
  valid_until: string;
  visit_status: GuestVisitStatus;
  created_at: string;
  updated_at: string;
}

export interface PreviewGuestQrRow {
  id: string;
  guest_visit_id: string;
  token_hash: string;
  token_prefix: string;
  raw_token_preview: string;
  status: "active" | "used" | "revoked" | "expired";
  valid_from: string;
  valid_until: string;
  issued_at: string;
}

export interface PreviewLocationRow {
  id: string;
  location_code: string;
  name: string;
  description: string | null;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  allowed_transaction_type: "check_in" | "check_out" | "both";
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
}

export interface PreviewLocationChallengeRow {
  id: string;
  location_id: string;
  challenge_hash: string;
  raw_challenge_preview: string;
  expires_at: string;
  created_at: string;
}

export interface PreviewCorrectionItem {
  correctedAt: string;
  correctedBy: string;
  reason: string;
  previousCheckInAt: string;
  previousCheckOutAt: string | null;
  newCheckInAt: string;
  newCheckOutAt: string | null;
}

export interface PreviewResidentLogRow {
  id: string;
  resident_id: string;
  unit_id: string | null;
  snapshot_resident_code: string;
  snapshot_resident_name: string;
  snapshot_building_no: string;
  snapshot_unit_no: string;
  check_in_at: string;
  check_in_location_id: string | null;
  snapshot_check_in_location: string;
  check_in_latitude: number | null;
  check_in_longitude: number | null;
  check_in_distance_km: number | null;
  check_in_accuracy_meters: number | null;
  check_in_location_availability: "available" | "unavailable";
  check_out_at: string | null;
  check_out_location_id: string | null;
  snapshot_check_out_location: string | null;
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  check_out_distance_km: number | null;
  check_out_accuracy_meters: number | null;
  check_out_location_availability: "available" | "unavailable" | null;
  snapshot_reference_location: string | null;
  duration_minutes: number | null;
  entry_status: EntryStatus;
  verification_method:
    | "self_service_homeowner"
    | "self_service_qr_gps"
    | "staff_scanner_qr"
    | "staff_manual";
  location_verification_status: "verified" | "staff_override" | "not_applicable";
  processed_by: string | null;
  manual_reason: string | null;
  correction_history: PreviewCorrectionItem[];
  record_version: number;
  exported_batch_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PreviewGuestLogRow {
  id: string;
  guest_visit_id: string;
  guest_id: string;
  host_resident_id: string;
  snapshot_guest_code: string;
  snapshot_guest_name: string;
  snapshot_host_resident_code: string;
  snapshot_host_resident_name: string;
  snapshot_building_no: string;
  snapshot_unit_no: string;
  snapshot_purpose_of_visit: string;
  check_in_at: string;
  check_in_location_id: string | null;
  snapshot_check_in_location: string;
  check_in_latitude: number | null;
  check_in_longitude: number | null;
  check_in_distance_km: number | null;
  check_in_accuracy_meters: number | null;
  check_in_location_availability: "available" | "unavailable";
  check_out_at: string | null;
  check_out_location_id: string | null;
  snapshot_check_out_location: string | null;
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  check_out_distance_km: number | null;
  check_out_accuracy_meters: number | null;
  check_out_location_availability: "available" | "unavailable" | null;
  snapshot_reference_location: string | null;
  duration_minutes: number | null;
  entry_status: EntryStatus;
  verification_method:
    | "self_service_guest_qr"
    | "self_service_qr_gps"
    | "staff_scanner_qr"
    | "staff_manual";
  location_verification_status: "verified" | "staff_override" | "not_applicable";
  processed_by: string | null;
  manual_reason: string | null;
  correction_history: PreviewCorrectionItem[];
  record_version: number;
  exported_batch_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PreviewHistoricalResidentLogRow {
  id: string;
  original_record_id: string;
  resident_id: string | null;
  original_resident_code: string;
  original_resident_name: string;
  original_building_no: string;
  original_unit_no: string;
  check_in_at: string;
  check_out_at: string;
  check_in_location: string;
  check_out_location: string;
  check_in_latitude: number | null;
  check_in_longitude: number | null;
  check_in_distance_km: number | null;
  check_in_accuracy_meters: number | null;
  check_in_location_availability: "available" | "unavailable";
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  check_out_distance_km: number | null;
  check_out_accuracy_meters: number | null;
  check_out_location_availability: "available" | "unavailable";
  original_reference_location: string | null;
  duration_minutes: number;
  verification_method: string;
  original_export_code: string;
  import_batch_id: string;
  imported_at: string;
}

export interface PreviewHistoricalGuestLogRow {
  id: string;
  original_record_id: string;
  guest_id: string | null;
  host_resident_id: string | null;
  original_guest_code: string;
  original_guest_name: string;
  original_guest_visit_id: string;
  original_host_resident_code: string;
  original_host_resident_name: string;
  original_building_no: string;
  original_unit_no: string;
  purpose_of_visit: string;
  check_in_at: string;
  check_out_at: string;
  check_in_location: string;
  check_out_location: string;
  check_in_latitude: number | null;
  check_in_longitude: number | null;
  check_in_distance_km: number | null;
  check_in_accuracy_meters: number | null;
  check_in_location_availability: "available" | "unavailable";
  check_out_latitude: number | null;
  check_out_longitude: number | null;
  check_out_distance_km: number | null;
  check_out_accuracy_meters: number | null;
  check_out_location_availability: "available" | "unavailable";
  original_reference_location: string | null;
  duration_minutes: number;
  verification_method: string;
  original_export_code: string;
  import_batch_id: string;
  imported_at: string;
}

export interface PreviewExportBatchRow {
  id: string;
  export_code: string;
  start_date: string;
  end_date: string;
  scope: "resident" | "guest" | "both";
  file_format: "xlsx" | "csv";
  file_name: string;
  format_version: string;
  association_identifier: string;
  resident_record_count: number;
  guest_record_count: number;
  deleted_record_count: number;
  manifest_hash: string;
  eligible_resident_log_ids: Array<{ id: string; version: number }>;
  eligible_guest_log_ids: Array<{ id: string; version: number }>;
  status: "exported" | "deleted" | "failed";
  exported_by: string;
  deleted_by: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface PreviewImportBatchRow {
  id: string;
  import_code: string;
  original_export_code: string;
  file_name: string;
  imported_record_count: number;
  duplicate_record_count: number;
  invalid_record_count: number;
  removed_record_count: number;
  status: "imported" | "removed" | "failed";
  imported_by: string;
  created_at: string;
}

export interface PreviewDailySummaryRow {
  summary_date: string;
  resident_check_in_count: number;
  resident_check_out_count: number;
  guest_check_in_count: number;
  guest_check_out_count: number;
}

export interface PreviewAuditLogRow {
  id: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  reason: string | null;
  created_at: string;
}

export interface PreviewStaffAccountRow {
  id: string;
  email: string;
  full_name: string;
  role: "admin" | "staff" | "homeowner";
  is_active: boolean;
  approval_status: "pending" | "approved" | "rejected";
  homeowner_id: string | null;
  requested_building_no?: string | null;
  requested_unit_no?: string | null;
  created_at: string;
}

export interface PreviewHomeownerInvitationRow {
  id: string;
  invitation_code: string;
  homeowner_id: string | null;
  unit_id: string | null;
  homeowner_full_name: string;
  building_no: string;
  unit_no: string;
  expires_at: string;
  used_at: string | null;
  used_by_email: string | null;
  status: "active" | "used" | "expired" | "revoked";
  created_by: string;
  created_at: string;
}

export interface PreviewHomeownerRegistrationRow {
  id: string;
  email: string;
  full_name: string;
  first_name: string;
  last_name: string;
  mobile_number: string | null;
  requested_building_no: string;
  requested_unit_no: string;
  approval_status: "pending" | "approved" | "rejected";
  homeowner_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

interface PreviewStoreState {
  __version: number;
  buildings: BuildingRow[];
  units: UnitRow[];
  homeowners: HomeownerRow[];
  unitOwners: PreviewUnitOwnerRow[];
  residents: ResidentRow[];
  emergencyContacts: PreviewEmergencyContactRow[];
  residentQrCodes: PreviewResidentQrRow[];
  guests: PreviewGuestRow[];
  guestVisits: PreviewGuestVisitRow[];
  guestQrCodes: PreviewGuestQrRow[];
  locations: PreviewLocationRow[];
  locationChallenges: PreviewLocationChallengeRow[];
  residentLogs: PreviewResidentLogRow[];
  guestLogs: PreviewGuestLogRow[];
  historicalResidentLogs: PreviewHistoricalResidentLogRow[];
  historicalGuestLogs: PreviewHistoricalGuestLogRow[];
  exportBatches: PreviewExportBatchRow[];
  importBatches: PreviewImportBatchRow[];
  dailySummaries: PreviewDailySummaryRow[];
  auditLogs: PreviewAuditLogRow[];
  staffAccounts: PreviewStaffAccountRow[];
  homeownerRegistrations: PreviewHomeownerRegistrationRow[];
  homeownerInvitations: PreviewHomeownerInvitationRow[];
  settings: Record<string, string | number>;
  sequences: {
    building: number;
    unit: number;
    homeowner: number;
    resident: number;
    guest: number;
    visit: number;
    location: number;
    exportBatch: number;
    importBatch: number;
  };
}

const globalForPreview = globalThis as unknown as {
  __residentPortalPreviewStore?: PreviewStoreState;
};

const PREVIEW_STORE_VERSION = 3;

export function getPreviewStore(): PreviewStoreState {
  const existing = globalForPreview.__residentPortalPreviewStore;
  if (!existing || existing.__version !== PREVIEW_STORE_VERSION) {
    const nextState: PreviewStoreState = {
      __version: PREVIEW_STORE_VERSION,
      buildings: existing?.buildings ?? [],
      units: existing?.units ?? [],
      homeowners: existing?.homeowners ?? [],
      unitOwners: existing?.unitOwners ?? [],
      residents: existing?.residents ?? [],
      emergencyContacts: existing?.emergencyContacts ?? [],
      residentQrCodes: existing?.residentQrCodes ?? [],
      guests: existing?.guests ?? [],
      guestVisits: existing?.guestVisits ?? [],
      guestQrCodes: existing?.guestQrCodes ?? [],
      locations: existing?.locations ?? [],
      locationChallenges: existing?.locationChallenges ?? [],
      residentLogs: existing?.residentLogs ?? [],
      guestLogs: existing?.guestLogs ?? [],
      historicalResidentLogs: existing?.historicalResidentLogs ?? [],
      historicalGuestLogs: existing?.historicalGuestLogs ?? [],
      exportBatches: existing?.exportBatches ?? [],
      importBatches: existing?.importBatches ?? [],
      dailySummaries: existing?.dailySummaries ?? [],
      auditLogs: existing?.auditLogs ?? [],
      staffAccounts: existing?.staffAccounts ?? [
        {
          id: "00000000-0000-0000-0000-000000000000",
          email: "admin.preview@local.test",
          full_name: "Administrator (Setup Preview)",
          role: "admin",
          is_active: true,
          approval_status: "approved",
          homeowner_id: null,
          created_at: new Date().toISOString(),
        },
      ],
      homeownerRegistrations: existing?.homeownerRegistrations ?? [],
      homeownerInvitations: existing?.homeownerInvitations ?? [],
      settings: existing?.settings ?? {
        association_name: "Resident Portal",
        association_identifier: "ASSOC-001",
        display_timezone: "Asia/Manila",
        default_radius_meters: 50,
        default_guest_pass_hours: 12,
        location_challenge_seconds: 120,
        storage_warning_percent: 80,
        storage_critical_percent: 90,
        configured_storage_limit_mb: 500,
      },
      sequences: {
        building: existing?.sequences?.building ?? 0,
        unit: existing?.sequences?.unit ?? 0,
        homeowner: existing?.sequences?.homeowner ?? 0,
        resident: existing?.sequences?.resident ?? 0,
        guest: existing?.sequences?.guest ?? 0,
        visit: existing?.sequences?.visit ?? 0,
        location: existing?.sequences?.location ?? 0,
        exportBatch: existing?.sequences?.exportBatch ?? 0,
        importBatch: existing?.sequences?.importBatch ?? 0,
      },
    };
    globalForPreview.__residentPortalPreviewStore = nextState;
    return nextState;
  }
  return existing;
}

export function resetPreviewStore(): void {
  globalForPreview.__residentPortalPreviewStore = undefined;
}
