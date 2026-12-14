import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSessionProfile, PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { processHomeownerSelfCheckInOut } from "@/services/homeowner-portal.service";
import { ServiceError } from "@/services/property.service";
import { PresenceLocationError } from "@/services/presence-location.service";
import { accompanyingGuestsSchema } from "@/validations/guest";

const selfCheckInSchema = z
  .object({
    action: z.enum(["check_in", "check_out"]),
    residentId: z.string().uuid().optional(),
    residentIds: z.array(z.string().uuid()).min(1).max(20).optional(),
    petIds: z.array(z.string().uuid()).max(20).optional(),
    guests: accompanyingGuestsSchema.optional(),
    transportMode: z
      .enum(["registered_vehicle", "public_transport", "walking", "other"])
      .optional(),
    transportOther: z.string().trim().max(100).optional(),
    vehicleId: z.string().uuid().nullable().optional(),
    deviceId: z.string().uuid().optional(),
    coordinates: z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracyMeters: z.number().positive().optional().nullable(),
        timestampMs: z.number().int().positive().optional(),
      })
      .nullable()
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.guests && val.action !== "check_in") {
      ctx.addIssue({
        code: "custom",
        message: "You can add accompanying guests during check-in.",
        path: ["guests"],
      });
    }
    if (val.transportMode === "registered_vehicle" && !val.vehicleId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Select a registered vehicle.",
        path: ["vehicleId"],
      });
    }
    if (val.transportMode === "other" && !val.transportOther?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Specify the mode of transport.",
        path: ["transportOther"],
      });
    }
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
            ? "Your homeowner property profile is not linked yet. Complete account setup first."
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
    30,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many check-in/out requests. Wait before trying again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid check-in request." },
      { status: 400 },
    );
  }

  const parsed = selfCheckInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Invalid check-in or check-out parameters.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await processHomeownerSelfCheckInOut({
      homeownerId,
      residentId: parsed.data.residentId,
      residentIds: parsed.data.residentIds,
      petIds: parsed.data.petIds,
      guests: parsed.data.guests,
      transportMode: parsed.data.transportMode,
      transportOther: parsed.data.transportOther,
      vehicleId: parsed.data.vehicleId ?? null,
      action: parsed.data.action,
      coordinates: parsed.data.coordinates ?? null,
      deviceId: parsed.data.deviceId,
      actorId: context.profile.id,
      actorEmail: context.profile.email,
      actorName: context.profile.full_name,
    });
    return NextResponse.json({ data: result });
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
