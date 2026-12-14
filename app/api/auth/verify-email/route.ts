import { NextResponse, type NextRequest } from "next/server";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { verifyEmailOtpSchema } from "@/validations/auth";

export async function POST(request: NextRequest) {
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`verify-otp:${clientKey}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = verifyEmailOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Enter the 6-digit verification code.",
      },
      { status: 400 },
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    if (parsed.data.token !== "123456") {
      return NextResponse.json(
        { error: "This code is incorrect." },
        { status: 400 },
      );
    }
    const store = getPreviewStore();
    const account = store.staffAccounts.find(
      (a) => a.email.toLowerCase() === normalizedEmail,
    );
    if (account) {
      account.email_verified_at = nowIso;
    }
    return NextResponse.json({
      ok: true,
      message: "Email verified successfully.",
      redirectTo: "/homeowner/setup",
    });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Authentication service is not configured." },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: normalizedEmail,
    token: parsed.data.token,
    type: "signup",
  });

  if (error || !data.user) {
    const msg = error?.message.toLowerCase() ?? "";
    if (msg.includes("expired")) {
      return NextResponse.json(
        { error: "This code has expired. Request a new code." },
        { status: 400 },
      );
    }
    if (msg.includes("rate") || msg.includes("too many")) {
      return NextResponse.json(
        { error: "Too many requests. Try again later." },
        { status: 429 },
      );
    }
    return NextResponse.json(
      { error: "This code is incorrect." },
      { status: 400 },
    );
  }

  try {
    const adminClient = createAdminSupabaseClient();
    await adminClient
      .from("profiles")
      .update({
        email_verified_at: nowIso,
        approval_status: "approved",
      })
      .eq("id", data.user.id);
  } catch {
    // Non-fatal; Supabase Auth email_confirmed_at is already set
  }

  return NextResponse.json({
    ok: true,
    message: "Email verified successfully.",
    redirectTo: "/homeowner/setup",
  });
}
