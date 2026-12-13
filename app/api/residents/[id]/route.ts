import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { ServiceError } from "@/services/property.service";
import {
  getResidentProfile,
  updateResident,
} from "@/services/resident.service";
import { uuidSchema } from "@/validations/common";
import { updateResidentSchema } from "@/validations/resident";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("residents:read_sensitive");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid resident identifier." },
      { status: 400 },
    );
  }

  const profile = await getResidentProfile(id);
  if (!profile) {
    return NextResponse.json({ error: "Resident not found." }, { status: 404 });
  }

  return NextResponse.json({ data: profile });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("residents:manage");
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
      { error: "Enter valid resident information." },
      { status: 400 },
    );
  }

  const parsed = updateResidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid resident data." },
      { status: 400 },
    );
  }

  try {
    const updated = await updateResident(
      id,
      parsed.data,
      auth.context.profile.email,
    );
    return NextResponse.json({ data: updated });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to update resident." },
      { status: 500 },
    );
  }
}
