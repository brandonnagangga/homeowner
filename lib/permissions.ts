import type { UserRole } from "@/types";

export type Permission =
  | "properties:manage"
  | "homeowners:manage"
  | "registrations:manage"
  | "residents:manage"
  | "residents:read_basic"
  | "residents:read_sensitive"
  | "guests:manage"
  | "qr:manage_resident"
  | "qr:manage_guest"
  | "scanner:operate"
  | "locations:manage"
  | "logbook:read"
  | "logbook:manual_entry"
  | "logbook:correct"
  | "exports:manage"
  | "logs:delete_exported"
  | "history:import"
  | "history:remove"
  | "reports:view"
  | "staff:manage"
  | "settings:manage"
  | "audit:read"
  | "homeowner:portal";

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  admin: new Set<Permission>([
    "properties:manage",
    "homeowners:manage",
    "registrations:manage",
    "residents:manage",
    "residents:read_basic",
    "residents:read_sensitive",
    "guests:manage",
    "qr:manage_resident",
    "qr:manage_guest",
    "scanner:operate",
    "locations:manage",
    "logbook:read",
    "logbook:manual_entry",
    "logbook:correct",
    "exports:manage",
    "logs:delete_exported",
    "history:import",
    "history:remove",
    "reports:view",
    "staff:manage",
    "settings:manage",
    "audit:read",
  ]),
  staff: new Set<Permission>([
    "residents:read_basic",
    "guests:manage",
    "qr:manage_guest",
    "scanner:operate",
    "logbook:read",
    "logbook:manual_entry",
  ]),
  homeowner: new Set<Permission>(["homeowner:portal"]),
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function getRolePermissions(role: UserRole): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role]);
}
