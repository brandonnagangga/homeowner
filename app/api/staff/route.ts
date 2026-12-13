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
  isActive: z.boolean(),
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
    .select("id, full_name, email, role, is_active, approval_status, created_at")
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

  if (parsed.data.id === auth.context.profile.id && !parsed.data.isActive) {
    return NextResponse.json(
      { error: "You cannot deactivate your own administrator account." },
      { status: 400 },
    );
  }

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    const target = store.staffAccounts.find((a) => a.id === parsed.data.id);
    if (!target) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    target.is_active = parsed.data.isActive;
    return NextResponse.json({ data: target });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: parsed.data.isActive })
    .eq("id", parsed.data.id);

  if (error) {
    return NextResponse.json(
      { error: "Unable to update account status." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
