import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { updateLocation } from "@/services/location.service";
import { ServiceError } from "@/services/property.service";
import { uuidSchema } from "@/validations/common";
import { updateLocationSchema } from "@/validations/location";

export async function PATCH(
  request: NextRequest,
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid location information." },
      { status: 400 },
    );
  }

  const parsed = updateLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid location data." },
      { status: 400 },
    );
  }

  try {
    const loc = await updateLocation(
      id,
      parsed.data,
      auth.context.profile.email,
    );
    return NextResponse.json({ data: loc });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to update location." },
      { status: 500 },
    );
  }
}
