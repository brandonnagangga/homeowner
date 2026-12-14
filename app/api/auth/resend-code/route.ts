import { NextResponse, type NextRequest } from "next/server";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resendOtpSchema } from "@/validations/auth";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = resendOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";

  // Enforce 60-second resend cooldown per email
  const cooldown = checkRateLimit(`resend-cooldown:${normalizedEmail}`, 1, 60_000);
  if (!cooldown.allowed) {
    return NextResponse.json(
      {
        error: "Too many requests. Try again later.",
        retryAfterSeconds: cooldown.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(cooldown.retryAfterSeconds) },
      },
    );
  }

  const windowLimit = checkRateLimit(
    `resend-window:${clientKey}`,
    5,
    15 * 60 * 1000,
  );
  if (!windowLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(windowLimit.retryAfterSeconds) },
      },
    );
  }

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    return NextResponse.json({
      ok: true,
      message: "A new code was sent.",
    });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "The email could not be sent. Try again." },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: normalizedEmail,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("rate") || msg.includes("too many")) {
      return NextResponse.json(
        { error: "Too many requests. Try again later." },
        { status: 429 },
      );
    }
    return NextResponse.json(
      { error: "The email could not be sent. Try again." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    message: "A new code was sent.",
  });
}
