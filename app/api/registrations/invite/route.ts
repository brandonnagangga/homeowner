import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/api-auth";
import {
  createHomeownerInvitation,
  listHomeownerInvitations,
} from "@/services/invitation.service";
import { ServiceError } from "@/services/property.service";
import { uuidSchema } from "@/validations/common";

const createInviteSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  buildingNo: z.string().trim().min(1, "Building number is required.").max(40),
  unitNo: z.string().trim().min(1, "Unit number is required.").max(40),
  unitId: uuidSchema.optional().or(z.literal("")),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
});

export async function GET() {
  const auth = await requireApiPermission("registrations:manage");
  if (!auth.ok) return auth.response;

  const list = await listHomeownerInvitations();
  return NextResponse.json({ data: list });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("registrations:manage");
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid invitation details." },
      { status: 400 },
    );
  }

  try {
    const invite = await createHomeownerInvitation({
      ...parsed.data,
      unitId: parsed.data.unitId || undefined,
      actorEmail: auth.context.profile.email,
    });
    return NextResponse.json({ data: invite }, { status: 201 });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to create invitation code." },
      { status: 500 },
    );
  }
}
