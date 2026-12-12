import { NextResponse, type NextRequest } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { processCheckInOrOut } from "@/services/checkin.service";
import { ServiceError } from "@/services/property.service";
import { checkInOutSchema } from "@/validations/location";

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("scanner:operate");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Enter valid check-in or check-out details." },
      { status: 400 },
    );
  }

  const parsed = checkInOutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid transaction data." },
      { status: 400 },
    );
  }

  try {
    const result = await processCheckInOrOut(
      parsed.data,
      auth.context.profile.email,
    );
    return NextResponse.json({ data: result });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to process transaction." },
      { status: 500 },
    );
  }
}
