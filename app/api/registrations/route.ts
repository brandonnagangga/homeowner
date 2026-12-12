import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { ServiceError } from "@/services/property.service";
import { listHomeownerRegistrations } from "@/services/registration.service";

export async function GET() {
  const auth = await requireApiPermission("registrations:manage");
  if (!auth.ok) return auth.response;

  try {
    const items = await listHomeownerRegistrations();
    return NextResponse.json({ data: items });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to load registrations." },
      { status: 500 },
    );
  }
}
