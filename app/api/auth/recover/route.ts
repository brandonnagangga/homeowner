import { NextResponse, type NextRequest } from "next/server";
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
      {
        error: "Too many recovery requests. Wait before trying again.",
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
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }

  const parsed = recoverPasswordSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Enter a valid email address.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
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
  const { appUrl } = getPublicEnv();

  // Always return a neutral success response to prevent email enumeration.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl.replace(/\/$/, "")}/login`,
  });

  return NextResponse.json({
    ok: true,
    message:
      "If an active account matches this email address, a password reset link has been sent.",
  });
}
