import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  consumeInvitationCode,
  verifyInvitationCode,
} from "@/services/invitation.service";
import { ServiceError } from "@/services/property.service";
import { registerHomeownerAccount } from "@/services/registration.service";
import { registerHomeownerSchema } from "@/validations/auth";

export async function POST(request: NextRequest) {
  const clientKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`register:${clientKey}`, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Wait before trying again." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid registration details." },
      { status: 400 },
    );
  }

  const parsed = registerHomeownerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid registration details." },
      { status: 400 },
    );
  }

  try {
    // Enforce single-use, unexpired invitation code before creating account
    const invitation = await verifyInvitationCode(parsed.data.invitationCode);
    const result = await registerHomeownerAccount({
      ...parsed.data,
      requestedBuildingNo: invitation.buildingNo,
      requestedUnitNo: invitation.unitNo,
    });
    await consumeInvitationCode(invitation.invitationCode, parsed.data.email);

    return NextResponse.json(
      {
        ok: true,
        data: result,
        message:
          "Account created. Verify your email address and complete your resident information after administrator activation.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to create homeowner account." },
      { status: 500 },
    );
  }
}
