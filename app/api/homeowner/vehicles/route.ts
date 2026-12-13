import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSessionProfile, PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import {
  addHomeownerVehicle,
  removeHomeownerVehicle,
} from "@/services/homeowner-portal.service";
import { ServiceError } from "@/services/property.service";

const createVehicleSchema = z.object({
  unitId: z.string().uuid().nullable().optional(),
  vehicleType: z.enum([
    "Car",
    "Motorcycle",
    "SUV / Van",
    "Bicycle / E-Bike",
    "Other",
  ]),
  plateNumber: z.string().trim().min(2, "Enter plate number.").max(30),
  makeModel: z.string().trim().max(100).optional(),
  color: z.string().trim().max(40).optional(),
});

const deleteVehicleSchema = z.object({
  id: z.string().uuid(),
});

function resolveHomeownerId(
  context: Awaited<ReturnType<typeof getCurrentSessionProfile>>,
): string | null {
  if (!context) return null;
  if (context.profile.role === "homeowner") return context.profile.homeowner_id;
  if (context.isPreviewMode) return PREVIEW_HOMEOWNER_ID;
  return null;
}

export async function POST(request: NextRequest) {
  const context = await getCurrentSessionProfile();
  if (!context) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const homeownerId = resolveHomeownerId(context);
  if (!homeownerId) {
    return NextResponse.json({ error: "Access not allowed." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createVehicleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid vehicle details." },
      { status: 400 },
    );
  }

  try {
    const vehicle = await addHomeownerVehicle({
      homeownerId,
      unitId: parsed.data.unitId ?? null,
      vehicleType: parsed.data.vehicleType,
      plateNumber: parsed.data.plateNumber,
      makeModel: parsed.data.makeModel,
      color: parsed.data.color,
    });
    return NextResponse.json({ data: vehicle }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to add vehicle." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const context = await getCurrentSessionProfile();
  if (!context) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const homeownerId = resolveHomeownerId(context);
  if (!homeownerId) {
    return NextResponse.json({ error: "Access not allowed." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = deleteVehicleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid vehicle ID." }, { status: 400 });
  }

  try {
    await removeHomeownerVehicle({ homeownerId, vehicleId: parsed.data.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to remove vehicle." },
      { status: 500 },
    );
  }
}
