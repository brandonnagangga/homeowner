import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  getGuardConsoleData,
  processGuardCheckInOrOut,
} from "@/services/checkin.service";
import { ServiceError } from "@/services/property.service";
import { guardCheckInOutSchema } from "@/validations/location";

export async function GET() {
  const auth = await requireApiPermission("checkin:guard_assist");
  if (!auth.ok) return auth.response;

  const data = await getGuardConsoleData();
  return NextResponse.json({ data });
}

export async function POST(request: Request) {
  const auth = await requireApiPermission("checkin:guard_assist");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = guardCheckInOutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid check-in/out request.",
        },
        { status: 400 },
      );
    }

    const result = await processGuardCheckInOrOut(parsed.data, {
      id: auth.context.profile.id,
      email: auth.context.profile.email,
      fullName: auth.context.profile.full_name,
    });
    return NextResponse.json({ data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to process check-in or check-out." },
      { status: 500 },
    );
  }
}
