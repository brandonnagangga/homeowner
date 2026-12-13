import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/api-auth";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const changePasswordSchema = z.object({
  userId: z.string().uuid("Select a valid user account."),
  newPassword: z
    .string()
    .min(8, "Password must contain at least 8 characters.")
    .max(128, "Password must not exceed 128 characters."),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("staff:manage");
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit(
    `staff-password:${auth.context.profile.id}`,
    15,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Too many password change requests. Wait before trying again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Enter a valid password (at least 8 characters).",
      },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    const target = store.staffAccounts.find(
      (account) => account.id === parsed.data.userId,
    );
    if (!target) {
      return NextResponse.json(
        { error: "Account not found." },
        { status: 404 },
      );
    }

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: auth.context.profile.email,
      action: "Account Password Changed",
      entity_type: "profile",
      entity_id: target.id,
      reason: `Changed password for ${target.full_name} (${target.email})`,
      created_at: now,
    });

    return NextResponse.json({
      ok: true,
      message: `Password updated for ${target.full_name}.`,
    });
  }

  let adminClient;
  try {
    adminClient = createAdminSupabaseClient();
  } catch {
    return NextResponse.json(
      {
        error:
          "Server configuration incomplete: SUPABASE_SERVICE_ROLE_KEY is required to change passwords.",
      },
      { status: 500 },
    );
  }

  const { data: targetProfile } = await adminClient
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("id", parsed.data.userId)
    .maybeSingle();

  if (!targetProfile) {
    return NextResponse.json(
      { error: "Account not found." },
      { status: 404 },
    );
  }

  const { error: updateError } =
    await adminClient.auth.admin.updateUserById(parsed.data.userId, {
      password: parsed.data.newPassword,
      email_confirm: true,
    });

  if (updateError) {
    return NextResponse.json(
      {
        error:
          updateError.message || "Unable to update the password. Try again.",
      },
      { status: 400 },
    );
  }

  await adminClient.from("audit_logs").insert({
    actor_email: auth.context.profile.email,
    action: "Account Password Changed",
    entity_type: "profile",
    entity_id: targetProfile.id,
    reason: `Changed password for ${targetProfile.full_name} (${targetProfile.email})`,
  });

  return NextResponse.json({
    ok: true,
    message: `Password updated for ${targetProfile.full_name}.`,
  });
}
