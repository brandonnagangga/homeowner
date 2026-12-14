import { NextResponse, type NextRequest } from "next/server";
import { isSetupPreviewAllowed } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resetPasswordSchema } from "@/validations/auth";

export async function POST(request: NextRequest) {
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`reset-pw:${clientKey}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Enter a valid new password.",
      },
      { status: 400 },
    );
  }

  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    return NextResponse.json({
      ok: true,
      message: "Password updated successfully.",
      redirectTo: "/login",
    });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      {
        error:
          "Your recovery session has expired. Request a new password recovery email.",
      },
      { status: 401 },
    );
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return NextResponse.json(
      { error: "Unable to update your password. Try again." },
      { status: 400 },
    );
  }

  await supabase.auth.signOut();

  return NextResponse.json({
    ok: true,
    message: "Password updated successfully.",
    redirectTo: "/login",
  });
}
