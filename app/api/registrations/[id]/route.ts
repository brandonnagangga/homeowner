import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { ServiceError } from "@/services/property.service";
import { reviewHomeownerRegistration } from "@/services/registration.service";
import { reviewRegistrationSchema } from "@/validations/auth";
import { uuidSchema } from "@/validations/common";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiPermission("registrations:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid registration identifier." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid review details." },
      { status: 400 },
    );
  }

  const parsed = reviewRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review request." },
      { status: 400 },
    );
  }

  try {
    const updated = await reviewHomeownerRegistration(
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
      { error: "Unable to review registration." },
      { status: 500 },
    );
  }
}
