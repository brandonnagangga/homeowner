import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { ServiceError, updateBuilding } from "@/services/property.service";
import { uuidSchema } from "@/validations/common";
import { updateBuildingSchema } from "@/validations/property";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("properties:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid building identifier." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid building information." },
      { status: 400 },
    );
  }

  const parsed = updateBuildingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid building data." },
      { status: 400 },
    );
  }

  try {
    const building = await updateBuilding(id, parsed.data);
    return NextResponse.json({ data: building });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to update building." },
      { status: 500 },
    );
  }
}
