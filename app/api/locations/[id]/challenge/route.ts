import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { generateLocationChallenge } from "@/services/location.service";
import { ServiceError } from "@/services/property.service";
import { uuidSchema } from "@/validations/common";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("locations:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid location identifier." },
      { status: 400 },
    );
  }

  try {
    const challenge = await generateLocationChallenge(id);
    return NextResponse.json({ data: challenge });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to generate location QR challenge." },
      { status: 500 },
    );
  }
}
