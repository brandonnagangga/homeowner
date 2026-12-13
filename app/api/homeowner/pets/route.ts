import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSessionProfile, PREVIEW_HOMEOWNER_ID } from "@/lib/auth";
import {
  addHomeownerPet,
  removeHomeownerPet,
} from "@/services/homeowner-portal.service";
import { ServiceError } from "@/services/property.service";

const createPetSchema = z.object({
  unitId: z.string().uuid().nullable().optional(),
  petName: z.string().trim().min(1, "Enter pet name.").max(80),
  petType: z.enum(["Dog", "Cat", "Bird", "Other"]),
  breed: z.string().trim().max(80).optional(),
  color: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(200).optional(),
});

const deletePetSchema = z.object({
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
  const parsed = createPetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid pet details." },
      { status: 400 },
    );
  }

  try {
    const pet = await addHomeownerPet({
      homeownerId,
      unitId: parsed.data.unitId ?? null,
      petName: parsed.data.petName,
      petType: parsed.data.petType,
      breed: parsed.data.breed,
      color: parsed.data.color,
      notes: parsed.data.notes,
    });
    return NextResponse.json({ data: pet }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to add pet." },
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
  const parsed = deletePetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid pet ID." }, { status: 400 });
  }

  try {
    await removeHomeownerPet({ homeownerId, petId: parsed.data.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to remove pet." },
      { status: 500 },
    );
  }
}
