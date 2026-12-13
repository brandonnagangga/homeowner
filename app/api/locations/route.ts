import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { createLocation, listLocations } from "@/services/location.service";
import { ServiceError } from "@/services/property.service";
import { createLocationSchema } from "@/validations/location";

export async function GET() {
  const auth = await requireApiPermission("checkin:guard_assist");
  if (!auth.ok) return auth.response;

  try {
    const locations = await listLocations();
    return NextResponse.json({ data: locations });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to load locations." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("locations:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid location information." },
      { status: 400 },
    );
  }

  const parsed = createLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid location data." },
      { status: 400 },
    );
  }

  try {
    const loc = await createLocation(parsed.data, auth.context.profile.email);
    return NextResponse.json({ data: loc }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to save location." },
      { status: 500 },
    );
  }
}
