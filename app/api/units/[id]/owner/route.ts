import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { assignUnitOwner, ServiceError } from "@/services/property.service";
import { assignUnitOwnerSchema } from "@/validations/property";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("properties:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid ownership details." },
      { status: 400 },
    );
  }

  const parsed = assignUnitOwnerSchema.safeParse({
    ...(typeof body === "object" && body !== null ? body : {}),
    unitId: id,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid ownership assignment.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await assignUnitOwner(parsed.data);
    return NextResponse.json({ data: result });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to assign homeowner to unit." },
      { status: 500 },
    );
  }
}
