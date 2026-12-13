import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  getCurrentSessionProfile,
  isSetupPreviewAllowed,
  PREVIEW_HOMEOWNER_ID,
} from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createHomeownerHouseholdResident } from "@/services/homeowner-portal.service";
import { ServiceError } from "@/services/property.service";
import {
  optionalPhoneDigitsSchema,
  optionalTextSchema,
  requiredPhoneDigitsSchema,
  requiredTextSchema,
} from "@/validations/common";

const setupSchema = z.object({
  relationshipToOwner: requiredTextSchema("Relationship to Owner", 80).default(
    "Owner",
  ),
  firstName: requiredTextSchema("First Name", 80),
  middleName: optionalTextSchema(80),
  lastName: requiredTextSchema("Last Name", 80),
  suffix: optionalTextSchema(20),
  dateOfBirth: optionalTextSchema(20),
  gender: optionalTextSchema(30),
  civilStatus: optionalTextSchema(30),
  mobileNumber: optionalPhoneDigitsSchema("Mobile Number"),
  companyName: optionalTextSchema(120),
  position: optionalTextSchema(100),
  workAddress: optionalTextSchema(250),
  emergencyFirstName: requiredTextSchema("Emergency Contact First Name", 80),
  emergencyLastName: requiredTextSchema("Emergency Contact Last Name", 80),
  emergencyContactNumber: requiredPhoneDigitsSchema(
    "Emergency Contact Number",
  ),
  emergencyRelationship: requiredTextSchema(
    "Emergency Contact Relationship",
    60,
  ),
  unitId: z.string().uuid(),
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
    return NextResponse.json({ error: "Access not allowed." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Complete all required fields.",
      },
      { status: 400 },
    );
  }

  try {
    await createHomeownerHouseholdResident({
      homeownerId,
      input: {
        ...parsed.data,
        email: context.profile.email,
        dateAccomplished: new Date().toISOString().slice(0, 10),
      },
      actorEmail: context.profile.email,
    });

    if (isSupabaseConfigured() && !isSetupPreviewAllowed()) {
      const adminClient = createAdminSupabaseClient();
      await adminClient
        .from("profiles")
        .update({
          onboarding_completed: true,
          full_name: `${parsed.data.firstName} ${parsed.data.lastName}`.trim(),
        })
        .eq("id", context.profile.id);
    }

    return NextResponse.json({
      ok: true,
      redirectTo: "/homeowner/dashboard",
    });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Unable to save your information." },
      { status: 500 },
    );
  }
}
