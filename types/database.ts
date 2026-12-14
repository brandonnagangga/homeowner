import type { ApprovalStatus, RecordStatus, UserRole } from "@/types";

export type PropertyVerificationStatus = "not_verified" | "verified";

export type TransportMode =
  | "registered_vehicle"
  | "public_transport"
  | "walking"
  | "other";

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  approval_status: ApprovalStatus;
  onboarding_completed?: boolean;
  email_verified_at?: string | null;
  property_verification_status?: PropertyVerificationStatus;
  property_verified_by?: string | null;
  property_verified_at?: string | null;
  homeowner_id: string | null;
  requested_building_no?: string | null;
  requested_unit_no?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BuildingRow {
  id: string;
  building_code: string;
  building_no: string;
  building_name: string | null;
  description: string | null;
  status: RecordStatus;
  created_at: string;
  updated_at: string;
}

export interface UnitRow {
  id: string;
  unit_code: string;
  building_id: string;
  unit_no: string;
  status: RecordStatus;
  created_at: string;
  updated_at: string;
}

export interface HomeownerRow {
  id: string;
  homeowner_code: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  suffix: string | null;
  mobile_number: string | null;
  email: string | null;
  status: RecordStatus;
  created_at: string;
  updated_at: string;
}

export interface ResidentRow {
  id: string;
  resident_code: string;
  unit_id: string;
  homeowner_id: string;
  relationship_to_owner: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  suffix: string | null;
  date_of_birth: string | null;
  gender: string | null;
  civil_status: string | null;
  mobile_number: string | null;
  email: string | null;
  company_name: string | null;
  position: string | null;
  work_address: string | null;
  date_accomplished: string | null;
  status: RecordStatus;
  registered_by: string | null;
  created_at: string;
  updated_at: string;
}

export type VisitPurpose =
  | "Family Visit"
  | "Personal Visit"
  | "Delivery"
  | "Service or Maintenance"
  | "Other";

export type GuestVisitStatus =
  | "expected"
  | "checked_in"
  | "completed"
  | "expired"
  | "cancelled";

export type EntryStatus = "checked_in" | "checked_out";
