import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyInvitationCode } from "@/services/invitation.service";
import { ServiceError } from "@/services/property.service";

const verifySchema = z.object({
  invitationCode: z.string().trim().min(3, "Enter your invitation code."),
});

export async function POST(request: NextRequest) {
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`verify-invite:${clientKey}`, 15, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Wait before trying again." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter an invitation code." },
      { status: 400 },
    );
  }

  try {
    const verified = await verifyInvitationCode(parsed.data.invitationCode);
    return NextResponse.json({ ok: true, data: verified });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to verify invitation code." },
      { status: 500 },
    );
  }
}
