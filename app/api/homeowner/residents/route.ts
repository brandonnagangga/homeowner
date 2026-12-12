import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSessionProfile, PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import { createHomeownerHouseholdResident } from "@/services/homeowner-portal.service";
import { ServiceError } from "@/services/property.service";
import { createResidentSchema } from "@/validations/resident";

const homeownerResidentSchema = createResidentSchema.omit({
  homeownerId: true,
});

export async function POST(request: NextRequest) {
  const context = await getCurrentSessionProfile();
  if (!context) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }

  const homeownerId =
    context.profile.role === "homeowner"
      ? context.profile.homeowner_id
      : context.isPreviewMode
        ? PREVIEW_HOMEOWNER_ID
        : null;

  if (!homeownerId) {
    return NextResponse.json({ error: "Access not allowed." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = homeownerResidentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid resident data." },
      { status: 400 },
    );
  }

  try {
    const resident = await createHomeownerHouseholdResident({
      homeownerId,
      input: parsed.data,
      actorEmail: context.profile.email,
    });
    return NextResponse.json({ data: resident }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to register household resident." },
      { status: 500 },
    );
  }
}
