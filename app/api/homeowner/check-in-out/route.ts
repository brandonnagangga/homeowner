import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSessionProfile, PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { processHomeownerSelfCheckInOut } from "@/services/homeowner-portal.service";
import { ServiceError } from "@/services/property.service";

const selfCheckInSchema = z.object({
  action: z.enum(["check_in", "check_out"]),
  residentId: z.string().uuid().optional(),
  coordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracyMeters: z.number().positive().optional().nullable(),
      timestampMs: z.number().int().positive().optional(),
    })
    .nullable()
    .optional(),
});

export async function POST(request: NextRequest) {
  const context = await getCurrentSessionProfile();
  if (!context) {
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  }

  const homeownerId =
    context.profile.role === "homeowner"
      ? context.profile.homeowner_id
      : context.isPreviewMode
        ? PREVIEW_HOMEOWNER_ID
        : null;

  if (!homeownerId) {
    return NextResponse.json(
      {
        error:
          context.profile.role === "homeowner"
            ? "Your homeowner property profile is not linked yet. Contact the administrator."
            : "Access not allowed.",
      },
      { status: 403 },
    );
  }

  if (
    context.profile.role === "homeowner" &&
    context.profile.approval_status === "rejected"
  ) {
    return NextResponse.json(
      { error: "Your account is not active. Contact the administrator." },
      { status: 403 },
    );
  }

  const rate = checkRateLimit(
    `homeowner-checkin:${homeownerId}`,
    20,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many check-in/out requests. Wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = selfCheckInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid check-in or check-out request." },
      { status: 400 },
    );
  }

  try {
    const result = await processHomeownerSelfCheckInOut({
      homeownerId,
      residentId: parsed.data.residentId,
      action: parsed.data.action,
      coordinates: parsed.data.coordinates ?? null,
      actorEmail: context.profile.email,
    });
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
