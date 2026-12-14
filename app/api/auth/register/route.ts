import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { registerHomeownerSchema } from "@/validations/auth";

export async function POST(request: NextRequest) {
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`register:${clientKey}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = registerHomeownerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Enter valid registration details.",
      },
      { status: 400 },
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    const store = getPreviewStore();
    if (
      store.staffAccounts.some(
        (account) => account.email.toLowerCase() === normalizedEmail,
      )
    ) {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 },
      );
    }

    const id = crypto.randomUUID();
    store.staffAccounts.unshift({
      id,
      email: normalizedEmail,
      full_name: normalizedEmail.split("@")[0] || "Homeowner",
      role: "homeowner",
      is_active: true,
      approval_status: "approved",
      email_verified_at: null,
      property_verification_status: "not_verified",
      homeowner_id: null,
      created_at: nowIso,
    });

    return NextResponse.json(
      {
        ok: true,
        email: normalizedEmail,
        redirectTo: `/verify-email?email=${encodeURIComponent(normalizedEmail)}`,
        message: "Enter the code sent to your email.",
      },
      { status: 201 },
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Authentication service is not configured." },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: parsed.data.password,
    options: {
      data: {
        role: "homeowner",
        full_name: normalizedEmail.split("@")[0] || "Homeowner",
      },
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("already") || msg.includes("registered")) {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 },
      );
    }
    if (msg.includes("rate limit") || msg.includes("too many")) {
      return NextResponse.json(
        { error: "Too many requests. Try again later." },
        { status: 429 },
      );
    }
    if (msg.includes("smtp") || msg.includes("email") || msg.includes("sending")) {
      return NextResponse.json(
        { error: "The email could not be sent. Try again." },
        { status: 502 },
      );
    }
    return NextResponse.json(
      { error: "Unable to create account. Try again." },
      { status: 400 },
    );
  }

  // Supabase returns an empty identities array when the email is already registered
  if (!data.user || (data.user.identities && data.user.identities.length === 0)) {
    return NextResponse.json(
      { error: "An account with this email address already exists." },
      { status: 409 },
    );
  }

  // Ensure server-side Homeowner profile exists (never allow privileged roles from public signup)
  try {
    const adminClient = createAdminSupabaseClient();
    await adminClient.from("profiles").upsert({
      id: data.user.id,
      email: normalizedEmail,
      full_name: normalizedEmail.split("@")[0] || "Homeowner",
      role: "homeowner",
      is_active: true,
      approval_status: "approved",
      onboarding_completed: false,
      email_verified_at: null,
      property_verification_status: "not_verified",
    });
  } catch {
    // Profile trigger will still create the row if service role key is unavailable
  }

  return NextResponse.json(
    {
      ok: true,
      email: normalizedEmail,
      redirectTo: `/verify-email?email=${encodeURIComponent(normalizedEmail)}`,
      message: "Enter the code sent to your email.",
    },
    { status: 201 },
  );
}
