import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/api-auth";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Enter full name.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128),
  role: z.enum(["staff", "admin"]).default("staff"),
});

const toggleStaffSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean().optional(),
  propertyVerificationStatus: z.enum(["verified", "not_verified"]).optional(),
  fullName: z.string().trim().min(2, "Enter full name.").max(120).optional(),
  requestedBuildingNo: z.string().trim().max(40).optional().nullable(),
  requestedUnitNo: z.string().trim().max(40).optional().nullable(),
});

export async function GET() {
  const auth = await requireApiPermission("staff:manage");
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    return NextResponse.json({ data: getPreviewStore().staffAccounts });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, is_active, approval_status, email_verified_at, property_verification_status, requested_building_no, requested_unit_no, created_at",
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Unable to load accounts." },
      { status: 500 },
    );
  }
  return NextResponse.json({ data: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("staff:manage");
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit(
    `staff-create:${auth.context.profile.id}`,
    20,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many account creation requests. Wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid account details." },
      { status: 400 },
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const now = new Date().toISOString();

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    if (
      store.staffAccounts.some(
        (a) => a.email.toLowerCase() === normalizedEmail,
      )
    ) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 },
      );
    }

    const row = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      full_name: parsed.data.fullName,
      role: parsed.data.role,
      is_active: true,
      approval_status: "approved" as const,
      homeowner_id: null,
      created_at: now,
    };
    store.staffAccounts.unshift(row);
    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: auth.context.profile.email,
      action:
        parsed.data.role === "staff"
          ? "Guard Account Created"
          : "Admin Account Created",
      entity_type: "profile",
      entity_id: row.id,
      reason: `${parsed.data.fullName} (${normalizedEmail})`,
      created_at: now,
    });
    return NextResponse.json({ data: row }, { status: 201 });
  }

  let adminClient;
  try {
    adminClient = createAdminSupabaseClient();
  } catch {
    return NextResponse.json(
      {
        error:
          "Server configuration incomplete: SUPABASE_SERVICE_ROLE_KEY is required to create accounts.",
      },
      { status: 500 },
    );
  }

  const { data: created, error: createErr } =
    await adminClient.auth.admin.createUser({
      email: normalizedEmail,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName,
        role: parsed.data.role,
      },
    });

  if (createErr || !created.user) {
    const msg = createErr?.message?.toLowerCase() ?? "";
    return NextResponse.json(
      {
        error:
          msg.includes("already") || msg.includes("exists")
            ? "An account with this email already exists."
            : (createErr?.message ?? "Unable to create account."),
      },
      { status: msg.includes("already") ? 409 : 400 },
    );
  }

  await adminClient.from("profiles").upsert({
    id: created.user.id,
    email: normalizedEmail,
    full_name: parsed.data.fullName,
    role: parsed.data.role,
    is_active: true,
    approval_status: "approved",
    onboarding_completed: true,
  });

  await adminClient.from("audit_logs").insert({
    actor_email: auth.context.profile.email,
    action:
      parsed.data.role === "staff"
        ? "Guard Account Created"
        : "Admin Account Created",
    entity_type: "profile",
    entity_id: created.user.id,
    reason: `${parsed.data.fullName} (${normalizedEmail})`,
  });

  return NextResponse.json(
    {
      data: {
        id: created.user.id,
        email: normalizedEmail,
        full_name: parsed.data.fullName,
        role: parsed.data.role,
        is_active: true,
      },
    },
    { status: 201 },
  );
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiPermission("staff:manage");
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit(
    `staff-toggle:${auth.context.profile.id}`,
    30,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many account status requests. Wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = toggleStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid account status update." },
      { status: 400 },
    );
  }

  if (
    parsed.data.id === auth.context.profile.id &&
    parsed.data.isActive === false
  ) {
    return NextResponse.json(
      { error: "You cannot suspend your own administrator account." },
      { status: 400 },
    );
  }

  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    const target = store.staffAccounts.find((a) => a.id === parsed.data.id);
    if (!target) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    if (parsed.data.isActive !== undefined) {
      target.is_active = parsed.data.isActive;
      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: auth.context.profile.email,
        action: parsed.data.isActive ? "Account Restored" : "Account Suspended",
        entity_type: "profile",
        entity_id: target.id,
        reason: `${target.full_name} (${target.email})`,
        created_at: nowIso,
      });
    }
    if (parsed.data.propertyVerificationStatus !== undefined) {
      target.property_verification_status =
        parsed.data.propertyVerificationStatus;
      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: auth.context.profile.email,
        action: "Property Verification Updated",
        entity_type: "profile",
        entity_id: target.id,
        reason: `${target.full_name}: ${parsed.data.propertyVerificationStatus}`,
        created_at: nowIso,
      });
    }
    if (parsed.data.fullName !== undefined) {
      target.full_name = parsed.data.fullName;
    }
    if (parsed.data.requestedBuildingNo !== undefined) {
      target.requested_building_no = parsed.data.requestedBuildingNo || null;
    }
    if (parsed.data.requestedUnitNo !== undefined) {
      target.requested_unit_no = parsed.data.requestedUnitNo || null;
    }
    if (
      parsed.data.fullName !== undefined ||
      parsed.data.requestedBuildingNo !== undefined ||
      parsed.data.requestedUnitNo !== undefined
    ) {
      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: auth.context.profile.email,
        action: "Account Details Corrected",
        entity_type: "profile",
        entity_id: target.id,
        reason: `${target.full_name} (Bldg ${target.requested_building_no ?? "—"} · Unit ${target.requested_unit_no ?? "—"})`,
        created_at: nowIso,
      });
    }
    return NextResponse.json({ data: target });
  }

  const supabase = await createServerSupabaseClient();
  const updates: Record<string, unknown> = {};
  if (parsed.data.isActive !== undefined) {
    updates.is_active = parsed.data.isActive;
  }
  if (parsed.data.propertyVerificationStatus !== undefined) {
    updates.property_verification_status = parsed.data.propertyVerificationStatus;
    updates.property_verified_by =
      parsed.data.propertyVerificationStatus === "verified"
        ? auth.context.profile.id
        : null;
    updates.property_verified_at =
      parsed.data.propertyVerificationStatus === "verified" ? nowIso : null;
  }
  if (parsed.data.fullName !== undefined) {
    updates.full_name = parsed.data.fullName;
  }
  if (parsed.data.requestedBuildingNo !== undefined) {
    updates.requested_building_no = parsed.data.requestedBuildingNo || null;
  }
  if (parsed.data.requestedUnitNo !== undefined) {
    updates.requested_unit_no = parsed.data.requestedUnitNo || null;
  }

  const { data: updatedProfile, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", parsed.data.id)
    .select("homeowner_id")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Unable to update account." },
      { status: 500 },
    );
  }

  // Sync corrected name onto linked homeowner record when applicable
  if (parsed.data.fullName && updatedProfile?.homeowner_id) {
    const parts = parsed.data.fullName.trim().split(/\s+/);
    const firstName = parts[0] ?? parsed.data.fullName;
    const lastName = parts.length > 1 ? parts.slice(1).join(" ") : parts[0];
    await supabase
      .from("homeowners")
      .update({ first_name: firstName, last_name: lastName })
      .eq("id", updatedProfile.homeowner_id);
  }

  await supabase.from("audit_logs").insert({
    actor_email: auth.context.profile.email,
    action:
      parsed.data.fullName !== undefined ||
      parsed.data.requestedBuildingNo !== undefined ||
      parsed.data.requestedUnitNo !== undefined
        ? "Account Details Corrected"
        : parsed.data.propertyVerificationStatus !== undefined
          ? "Property Verification Updated"
          : parsed.data.isActive
            ? "Account Restored"
            : "Account Suspended",
    entity_type: "profile",
    entity_id: parsed.data.id,
    reason: JSON.stringify(updates),
  });

  return NextResponse.json({ ok: true });
}
