import { NextResponse, type NextRequest } from "next/server";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { recoverPasswordSchema } from "@/validations/auth";

export async function POST(request: NextRequest) {
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`recover:${clientKey}`, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = recoverPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const genericMessage =
    "If an account exists for this email address, a recovery email was sent.";

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    return NextResponse.json({
      ok: true,
      message: genericMessage,
    });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "The email could not be sent. Try again." },
      { status: 503 },
    );
  }

  const origin =
    request.headers.get("origin") ?? getPublicEnv().appUrl ?? "http://localhost:3000";
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo: `${origin.replace(/\/$/, "")}/reset-password`,
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("rate") || msg.includes("too many")) {
      return NextResponse.json(
        { error: "Too many requests. Try again later." },
        { status: 429 },
      );
    }
    if (msg.includes("smtp") || msg.includes("sending")) {
      return NextResponse.json(
        { error: "The email could not be sent. Try again." },
        { status: 502 },
      );
    }
  }

  // Never disclose whether the email exists (prevents account enumeration)
  return NextResponse.json({
    ok: true,
    message: genericMessage,
  });
}
