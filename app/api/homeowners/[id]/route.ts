import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { ServiceError, updateHomeowner } from "@/services/property.service";
import { uuidSchema } from "@/validations/common";
import { updateHomeownerSchema } from "@/validations/property";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("homeowners:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid homeowner identifier." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid homeowner information." },
      { status: 400 },
    );
  }

  const parsed = updateHomeownerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid homeowner data." },
      { status: 400 },
    );
  }

  try {
    const homeowner = await updateHomeowner(id, parsed.data);
    return NextResponse.json({ data: homeowner });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to update homeowner." },
      { status: 500 },
    );
  }
}
