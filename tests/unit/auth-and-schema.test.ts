import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { changePasswordSchema } from "@/app/api/staff/password/route";
import { hasPermission } from "@/lib/permissions";
import { checkRateLimit, resetRateLimitStore } from "@/lib/rate-limit";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { loginSchema, recoverPasswordSchema } from "@/validations/auth";

afterEach(() => {
  resetRateLimitStore();
  vi.unstubAllEnvs();
});

describe("RBAC permissions", () => {
  it("grants administrators full management permissions", () => {
    expect(hasPermission("admin", "properties:manage")).toBe(true);
    expect(hasPermission("admin", "logs:delete_exported")).toBe(true);
    expect(hasPermission("admin", "exports:manage")).toBe(true);
    expect(hasPermission("admin", "staff:manage")).toBe(true);
  });

  it("restricts staff from admin-only actions", () => {
    expect(hasPermission("staff", "guests:manage")).toBe(true);
    expect(hasPermission("staff", "checkin:guard_assist")).toBe(true);
    expect(hasPermission("staff", "logbook:read")).toBe(true);
    expect(hasPermission("staff", "logs:delete_exported")).toBe(false);
    expect(hasPermission("staff", "exports:manage")).toBe(false);
    expect(hasPermission("staff", "staff:manage")).toBe(false);
    expect(hasPermission("staff", "settings:manage")).toBe(false);
  });
});

describe("Login rate limiter", () => {
  it("blocks requests after exceeding the configured limit", () => {
    expect(checkRateLimit("login:test", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("login:test", 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit("login:test", 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});

describe("Auth validation schemas", () => {
  it("rejects invalid email or short passwords", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "short" }).success).toBe(
      false,
    );
    expect(
      loginSchema.safeParse({
        email: "admin@association.org",
        password: "strongpassword123",
      }).success,
    ).toBe(true);
  });

  it("validates password recovery email", () => {
    expect(recoverPasswordSchema.safeParse({ email: "admin@association.org" }).success).toBe(
      true,
    );
    expect(recoverPasswordSchema.safeParse({ email: "" }).success).toBe(false);
  });

  it("validates admin change password payload", () => {
    expect(
      changePasswordSchema.safeParse({
        userId: "not-a-uuid",
        newPassword: "strongpassword123",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        userId: "550e8400-e29b-41d4-a716-446655440000",
        newPassword: "short",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        userId: "550e8400-e29b-41d4-a716-446655440000",
        newPassword: "NewSecurePassword123!",
      }).success,
    ).toBe(true);
  });
});

describe("Cloudflare Turnstile verification", () => {
  it("skips verification when TURNSTILE_SECRET_KEY is not configured", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const result = await verifyTurnstileToken(undefined);
    expect(result.ok).toBe(true);
  });

  it("rejects missing token when TURNSTILE_SECRET_KEY is configured", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "test-secret-key");
    const result = await verifyTurnstileToken("");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("security verification");
  });
});

describe("Phase 2 SQL migrations", () => {
  it("defines all required tables and partial unique constraints", () => {
    const schemaSql = readFileSync(
      path.join(process.cwd(), "supabase/migrations/202612120001_initial_schema.sql"),
      "utf8",
    );
    const rlsSql = readFileSync(
      path.join(process.cwd(), "supabase/migrations/202612120002_rls_policies.sql"),
      "utf8",
    );

    const requiredTables = [
      "profiles",
      "buildings",
      "units",
      "homeowners",
      "unit_owners",
      "residents",
      "emergency_contacts",
      "resident_qr_codes",
      "guests",
      "guest_visits",
      "guest_qr_codes",
      "locations",
      "resident_logs",
      "guest_logs",
      "historical_resident_logs",
      "historical_guest_logs",
      "export_batches",
      "import_batches",
      "daily_summaries",
      "audit_logs",
      "settings",
    ];

    for (const table of requiredTables) {
      expect(schemaSql).toContain(`create table public.${table}`);
      expect(rlsSql).toContain(`alter table public.${table} enable row level security`);
    }

    const removeQrSql = readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/202612130002_remove_qr_and_add_guard_fields.sql",
      ),
      "utf8",
    );

    expect(schemaSql).toContain("uq_resident_logs_one_open");
    expect(schemaSql).toContain("uq_guest_logs_one_open");
    expect(removeQrSql).toContain("drop table if exists public.resident_qr_codes");
    expect(removeQrSql).toContain("drop table if exists public.guest_qr_codes");
    expect(removeQrSql).toContain("add column if not exists recording_method");
    expect(removeQrSql).toContain("add column if not exists recorded_by_name");
  });
});
