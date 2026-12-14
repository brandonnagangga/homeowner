import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  getCurrentSessionProfile,
  isSetupPreviewAllowed,
  PREVIEW_HOMEOWNER_ID,
} from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  assignUnitOwner,
  createBuilding,
  createHomeowner,
  createUnit,
  ServiceError,
} from "@/services/property.service";
import { createResident } from "@/services/resident.service";
import {
  optionalPhoneDigitsSchema,
  optionalTextSchema,
  requiredPhoneDigitsSchema,
  requiredTextSchema,
} from "@/validations/common";

const setupSchema = z.object({
  // Step 1 — Personal Information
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
  // Step 2 — Emergency Contact
  emergencyFirstName: requiredTextSchema("Emergency Contact First Name", 80),
  emergencyLastName: requiredTextSchema("Emergency Contact Last Name", 80),
  emergencyMiddleName: optionalTextSchema(80),
  emergencySuffix: optionalTextSchema(20),
  emergencyContactNumber: requiredPhoneDigitsSchema(
    "Emergency Contact Number",
  ),
  emergencyRelationship: requiredTextSchema(
    "Emergency Contact Relationship",
    60,
  ),
  // Step 3 — Property Information
  unitId: z.string().uuid().optional().or(z.literal("")),
  buildingNo: requiredTextSchema("Building No.", 40),
  unitNo: requiredTextSchema("Unit No.", 40),
  registeredHomeownerName: requiredTextSchema(
    "Registered Homeowner Full Name",
    160,
  ),
  dateAccomplished: requiredTextSchema("Date Accomplished", 20),
});

export async function POST(request: NextRequest) {
  const context = await getCurrentSessionProfile();
  if (!context) {
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  }

  if (context.profile.role !== "homeowner" && !context.isPreviewMode) {
    return NextResponse.json({ error: "Access not allowed." }, { status: 403 });
  }

  const rate = checkRateLimit(
    `homeowner-setup:${context.profile.id}`,
    10,
    15 * 60 * 1000,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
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

  const data = parsed.data;
  const fullName = `${data.firstName} ${data.lastName}`.trim();
  const nowIso = new Date().toISOString();

  try {
    if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
      const store = getPreviewStore();
      let bldg = store.buildings.find(
        (b) => b.building_no.toLowerCase() === data.buildingNo.toLowerCase(),
      );
      if (!bldg) {
        bldg = await createBuilding({ buildingNo: data.buildingNo });
      }
      let unit = store.units.find(
        (u) =>
          u.building_id === bldg.id &&
          u.unit_no.toLowerCase() === data.unitNo.toLowerCase(),
      );
      if (!unit) {
        unit = await createUnit({ buildingId: bldg.id, unitNo: data.unitNo });
      }

      const homeownerId = context.profile.homeowner_id ?? PREVIEW_HOMEOWNER_ID;
      let homeowner = store.homeowners.find((h) => h.id === homeownerId);
      if (!homeowner) {
        const nameParts = data.registeredHomeownerName.trim().split(/\s+/);
        homeowner = await createHomeowner({
          firstName: nameParts[0] || data.firstName,
          lastName: nameParts.slice(1).join(" ") || data.lastName,
          email: context.profile.email,
          mobileNumber: data.mobileNumber || undefined,
        });
      }
      await assignUnitOwner({ unitId: unit.id, homeownerId: homeowner.id });
      await createResident(
        {
          unitId: unit.id,
          homeownerId: homeowner.id,
          relationshipToOwner: data.relationshipToOwner,
          firstName: data.firstName,
          middleName: data.middleName || undefined,
          lastName: data.lastName,
          suffix: data.suffix || undefined,
          dateOfBirth: data.dateOfBirth || undefined,
          gender: data.gender || undefined,
          civilStatus: data.civilStatus || undefined,
          mobileNumber: data.mobileNumber || undefined,
          email: context.profile.email,
          companyName: data.companyName || undefined,
          position: data.position || undefined,
          workAddress: data.workAddress || undefined,
          dateAccomplished: data.dateAccomplished,
          emergencyFirstName: data.emergencyFirstName,
          emergencyLastName: data.emergencyLastName,
          emergencyMiddleName: data.emergencyMiddleName || undefined,
          emergencySuffix: data.emergencySuffix || undefined,
          emergencyContactNumber: data.emergencyContactNumber,
          emergencyRelationship: data.emergencyRelationship,
        },
        context.profile.email,
      );

      return NextResponse.json({
        ok: true,
        redirectTo: "/homeowner/dashboard",
      });
    }

    const adminClient = createAdminSupabaseClient();

    // 1. Resolve or create Building & Unit
    let resolvedUnitId = data.unitId?.trim() || "";
    if (!resolvedUnitId) {
      const { data: existingBldg } = await adminClient
        .from("buildings")
        .select("id")
        .ilike("building_no", data.buildingNo)
        .maybeSingle();

      let buildingId = existingBldg?.id as string | undefined;
      if (!buildingId) {
        const { data: newBldg, error: bldgErr } = await adminClient
          .from("buildings")
          .insert({
            building_code: `BLDG-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
            building_no: data.buildingNo,
            status: "active",
          })
          .select("id")
          .single();
        if (bldgErr || !newBldg) {
          throw new ServiceError("Unable to register building record.", 500);
        }
        buildingId = newBldg.id as string;
      }

      const { data: existingUnit } = await adminClient
        .from("units")
        .select("id")
        .eq("building_id", buildingId)
        .ilike("unit_no", data.unitNo)
        .maybeSingle();

      if (existingUnit?.id) {
        resolvedUnitId = existingUnit.id as string;
      } else {
        const { data: newUnit, error: unitErr } = await adminClient
          .from("units")
          .insert({
            unit_code: `UNIT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
            building_id: buildingId,
            unit_no: data.unitNo,
            status: "active",
          })
          .select("id")
          .single();
        if (unitErr || !newUnit) {
          throw new ServiceError("Unable to register unit record.", 500);
        }
        resolvedUnitId = newUnit.id as string;
      }
    }

    // 2. Ensure Homeowner record exists and is linked to this profile & unit
    let homeownerId = context.profile.homeowner_id;
    if (!homeownerId) {
      const ownerParts = data.registeredHomeownerName.trim().split(/\s+/);
      const { data: createdOwner, error: ownerErr } = await adminClient
        .from("homeowners")
        .insert({
          homeowner_code: `OWN-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
          first_name: ownerParts[0] || data.firstName,
          last_name: ownerParts.slice(1).join(" ") || data.lastName,
          email: context.profile.email.toLowerCase(),
          mobile_number: data.mobileNumber || null,
          status: "active",
        })
        .select("id")
        .single();
      if (ownerErr || !createdOwner) {
        throw new ServiceError("Unable to create homeowner record.", 500);
      }
      homeownerId = createdOwner.id as string;
    }

    await adminClient
      .from("unit_owners")
      .insert({
        unit_id: resolvedUnitId,
        homeowner_id: homeownerId,
        ownership_start_date: nowIso.slice(0, 10),
        is_current: true,
      })
      .select("id")
      .maybeSingle();

    // 3. Create Resident + Emergency Contact (prevent duplicate if already onboarded)
    if (context.profile.onboarding_completed !== true) {
      const { data: createdResident, error: resErr } = await adminClient
        .from("residents")
        .insert({
          resident_code: `RES-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
          unit_id: resolvedUnitId,
          homeowner_id: homeownerId,
          relationship_to_owner: data.relationshipToOwner,
          first_name: data.firstName,
          middle_name: data.middleName || null,
          last_name: data.lastName,
          suffix: data.suffix || null,
          date_of_birth: data.dateOfBirth || null,
          gender: data.gender || null,
          civil_status: data.civilStatus || null,
          mobile_number: data.mobileNumber || null,
          email: context.profile.email.toLowerCase(),
          company_name: data.companyName || null,
          position: data.position || null,
          work_address: data.workAddress || null,
          date_accomplished: data.dateAccomplished || nowIso.slice(0, 10),
          status: "active",
        })
        .select("id")
        .single();

      if (resErr || !createdResident) {
        throw new ServiceError("Unable to save resident information.", 500);
      }

      await adminClient.from("emergency_contacts").insert({
        resident_id: createdResident.id,
        first_name: data.emergencyFirstName,
        middle_name: data.emergencyMiddleName || null,
        last_name: data.emergencyLastName,
        suffix: data.emergencySuffix || null,
        contact_number: data.emergencyContactNumber,
        relationship: data.emergencyRelationship,
        is_primary: true,
      });
    }

    // 4. Mark onboarding completed on profile
    await adminClient
      .from("profiles")
      .update({
        homeowner_id: homeownerId,
        full_name: fullName,
        requested_building_no: data.buildingNo,
        requested_unit_no: data.unitNo,
        onboarding_completed: true,
        approval_status: "approved",
        email_verified_at: context.profile.email_verified_at ?? nowIso,
      })
      .eq("id", context.profile.id);

    await adminClient.from("audit_logs").insert({
      actor_email: context.profile.email,
      action: "Homeowner Setup Completed",
      entity_type: "profile",
      entity_id: context.profile.id,
      reason: `Completed setup for Building ${data.buildingNo}, Unit ${data.unitNo}`,
    });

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
