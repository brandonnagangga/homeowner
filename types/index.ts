export type UserRole = "admin" | "staff" | "homeowner";
export type StaffRole = UserRole;

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type RecordStatus = "active" | "inactive" | "archived";

export type LocationAvailability = "available" | "unavailable";

export interface SupabaseHealthInfo {
  configured: boolean;
  connected: boolean;
  message: string;
}

export interface SystemHealthResponse {
  status: "ok" | "degraded";
  appName: string;
  timezone: string;
  timestamp: string;
  supabase: SupabaseHealthInfo;
}
