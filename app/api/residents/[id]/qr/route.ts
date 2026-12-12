import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { ServiceError } from "@/services/property.service";
import { replaceResidentQrPass } from "@/services/resident.service";
import { uuidSchema } from "@/validations/common";
import { replaceQrPassSchema } from "@/validations/resident";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("qr:manage_resident");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid resident identifier." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter a replacement reason." },
      { status: 400 },
    );
  }

  const parsed = replaceQrPassSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Replacement reason is required.",
      },
      { status: 400 },
    );
  }

  try {
    const qrCard = await replaceResidentQrPass(
      id,
      parsed.data.reason,
      auth.context.profile.email,
    );
    return NextResponse.json({ data: qrCard });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to replace QR pass." },
      { status: 500 },
    );
  }
}
