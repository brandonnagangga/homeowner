import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { loginSchema } from "@/validations/auth";

export async function POST(request: NextRequest) {
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`login:${clientKey}`, 10, 15 * 60 * 1000);

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Too many login attempts. Wait before trying again.",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid login details." },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Enter valid login details.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const turnstile = await verifyTurnstileToken(
    parsed.data.turnstileToken,
    clientKey,
  );
  if (!turnstile.ok) {
    return NextResponse.json(
      { error: turnstile.error ?? "Complete the security verification." },
      { status: 400 },
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase authentication is not configured. Add Supabase credentials to .env.local.",
      },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    const msg = error?.message?.toLowerCase() ?? "";
    if (msg.includes("email not confirmed")) {
      return NextResponse.json(
        {
          error:
            "This account email is not confirmed yet. Ask the administrator to change your password in Register Account to activate it.",
        },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { error: "Invalid email address or password." },
      { status: 401 },
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, is_active, approval_status, onboarding_completed, full_name")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: "This account is inactive. Contact the administrator." },
      { status: 403 },
    );
  }

  if (profile.role === "homeowner" && profile.approval_status !== "approved") {
    await supabase.auth.signOut();
    return NextResponse.json(
      {
        error:
          profile.approval_status === "rejected"
            ? "Your homeowner registration was rejected. Contact the administrator."
            : "Your homeowner account is pending administrator approval.",
      },
      { status: 403 },
    );
  }

  const redirectTo =
    profile.role === "homeowner"
      ? profile.onboarding_completed === false
        ? "/homeowner/setup"
        : "/homeowner/dashboard"
      : profile.role === "staff"
        ? "/check-in"
        : "/dashboard";

  return NextResponse.json({
    ok: true,
    redirectTo,
    user: {
      id: profile.id,
      fullName: profile.full_name,
      role: profile.role,
    },
  });
}
