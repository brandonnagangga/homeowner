import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getGuardConsoleData,
  processGuardCheckInOrOut,
} from "@/services/checkin.service";
import { ServiceError } from "@/services/property.service";
import { PresenceLocationError } from "@/services/presence-location.service";
import { getHostPresence } from "@/services/occupancy.service";
import { guardCheckInOutSchema } from "@/validations/location";
import { uuidSchema } from "@/validations/common";

export async function GET(request: Request) {
  const auth = await requireApiPermission("checkin:guard_assist");
  if (!auth.ok) return auth.response;

  const hostId = new URL(request.url).searchParams.get("hostResidentId");
  try {
    if (hostId !== null) {
      const parsed = uuidSchema.safeParse(hostId);
      if (!parsed.success) return NextResponse.json({ error: "Select a host resident." }, { status: 400 });
      return NextResponse.json({ data: await getHostPresence(parsed.data) }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json({ data: await getGuardConsoleData() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof ServiceError ? error.message : "Cannot load check-in information." },
      { status: error instanceof ServiceError ? error.statusCode : 503 });
  }
}

export async function POST(request: Request) {
  const auth = await requireApiPermission("checkin:guard_assist");
  if (!auth.ok) return auth.response;

  const rate = checkRateLimit(
    `guard-checkin:${auth.context.profile.id}`,
    60,
    60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many check-in/out requests. Wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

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
    if (error instanceof PresenceLocationError) {
      return NextResponse.json(
        { error: error.message, distanceMeters: error.distanceMeters },
        { status: error.statusCode },
      );
    }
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
