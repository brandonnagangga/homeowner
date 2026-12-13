import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSessionProfile, isSetupPreviewAllowed } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const selfChangePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(1, "Enter your current password.")
    .max(128),
  newPassword: z
    .string()
    .min(8, "New password must contain at least 8 characters.")
    .max(128, "New password must not exceed 128 characters."),
});

export async function POST(request: NextRequest) {
  const context = await getCurrentSessionProfile();
  if (!context) {
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  }

  const rate = checkRateLimit(
    `self-password:${context.profile.id}`,
    10,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many password change attempts. Wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = selfChangePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Enter valid password details.",
      },
      { status: 400 },
    );
  }

  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return NextResponse.json(
      { error: "New password must be different from your current password." },
      { status: 400 },
    );
  }

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    return NextResponse.json({
      ok: true,
      message: "Password updated successfully.",
    });
  }

  const supabase = await createServerSupabaseClient();

  // Verify current password first
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: context.profile.email.trim().toLowerCase(),
    password: parsed.data.currentPassword,
  });

  if (verifyError) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 400 },
    );
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateError) {
    return NextResponse.json(
      { error: "Unable to update password. Try again." },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Password updated successfully.",
  });
}
