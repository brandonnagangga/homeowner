import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewHomeownerRegistrationRow,
} from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  assignUnitOwner,
  createBuilding,
  createHomeowner,
  createUnit,
  ServiceError,
} from "@/services/property.service";
import type {
  RegisterHomeownerInput,
  ReviewRegistrationInput,
} from "@/validations/auth";

export type HomeownerRegistrationRecord = PreviewHomeownerRegistrationRow;

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

export async function registerHomeownerAccount(
  input: RegisterHomeownerInput,
): Promise<{
  id: string;
  email: string;
  homeownerId: string;
  approvalStatus: "approved";
  onboardingCompleted: false;
}> {
  const fullName = `${input.firstName} ${input.lastName}`.trim();
  const normalizedEmail = input.email.toLowerCase();
  const now = new Date().toISOString();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const exists = store.staffAccounts.some(
      (r) => r.email.toLowerCase() === normalizedEmail,
    );
    if (exists) {
      throw new ServiceError(
        "An account with this email address already exists. Sign in instead.",
        409,
      );
    }

    // Ensure Building, Unit, Homeowner, and Unit Owner exist immediately
    let bldg = store.buildings.find(
      (b) => b.building_no.toLowerCase() === input.requestedBuildingNo.toLowerCase(),
    );
    if (!bldg) {
      bldg = await createBuilding({ buildingNo: input.requestedBuildingNo });
    }
    let unit = store.units.find(
      (u) =>
        u.building_id === bldg.id &&
        u.unit_no.toLowerCase() === input.requestedUnitNo.toLowerCase(),
    );
    if (!unit) {
      unit = await createUnit({
        buildingId: bldg.id,
        unitNo: input.requestedUnitNo,
      });
    }

    const homeowner = await createHomeowner({
      firstName: input.firstName,
      lastName: input.lastName,
      email: normalizedEmail,
      mobileNumber: input.mobileNumber || undefined,
    });
    await assignUnitOwner({ unitId: unit.id, homeownerId: homeowner.id });

    const id = crypto.randomUUID();
    store.homeownerRegistrations.unshift({
      id,
      email: normalizedEmail,
      full_name: fullName,
      first_name: input.firstName,
      last_name: input.lastName,
      mobile_number: input.mobileNumber || null,
      requested_building_no: input.requestedBuildingNo,
      requested_unit_no: input.requestedUnitNo,
      approval_status: "approved",
      homeowner_id: homeowner.id,
      reviewed_by: "invitation_auto",
      reviewed_at: now,
      created_at: now,
    });

    store.staffAccounts.push({
      id,
      email: normalizedEmail,
      full_name: fullName,
      role: "homeowner",
      is_active: true,
      approval_status: "approved",
      homeowner_id: homeowner.id,
      requested_building_no: input.requestedBuildingNo,
      requested_unit_no: input.requestedUnitNo,
      created_at: now,
    });

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: normalizedEmail,
      action: "Homeowner Account Created",
      entity_type: "homeowner",
      entity_id: homeowner.homeowner_code,
      reason: `Building ${input.requestedBuildingNo}, Unit ${input.requestedUnitNo} (via invitation)`,
      created_at: now,
    });

    return {
      id,
      email: normalizedEmail,
      homeownerId: homeowner.id,
      approvalStatus: "approved",
      onboardingCompleted: false,
    };
  }

  // Live Supabase path: create confirmed user immediately (no email verification needed)
  let adminClient;
  try {
    adminClient = createAdminSupabaseClient();
  } catch {
    throw new ServiceError(
      "Server configuration incomplete: SUPABASE_SERVICE_ROLE_KEY is required for instant account creation.",
      500,
    );
  }

  const { data: created, error: createErr } =
    await adminClient.auth.admin.createUser({
      email: normalizedEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: "homeowner",
        requested_building_no: input.requestedBuildingNo,
        requested_unit_no: input.requestedUnitNo,
      },
    });

  if (createErr || !created.user) {
    const msg = createErr?.message?.toLowerCase() ?? "";
    if (msg.includes("already") || msg.includes("exists")) {
      throw new ServiceError(
        "An account with this email address already exists. Sign in instead.",
        409,
      );
    }
    throw new ServiceError(
      createErr?.message ?? "Unable to create homeowner account.",
      400,
    );
  }

  // Ensure Building & Unit exist
  const { data: existingBldg } = await adminClient
    .from("buildings")
    .select("id")
    .eq("building_no", input.requestedBuildingNo)
    .maybeSingle();

  let buildingId = existingBldg?.id as string | undefined;
  if (!buildingId) {
    const { data: newBldg } = await adminClient
      .from("buildings")
      .insert({
        building_code: `BLDG-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
        building_no: input.requestedBuildingNo,
        status: "active",
      })
      .select("id")
      .single();
    buildingId = newBldg?.id as string | undefined;
  }

  let unitId: string | null = null;
  if (buildingId) {
    const { data: existingUnit } = await adminClient
      .from("units")
      .select("id")
      .eq("building_id", buildingId)
      .eq("unit_no", input.requestedUnitNo)
      .maybeSingle();

    if (existingUnit?.id) {
      unitId = existingUnit.id as string;
    } else {
      const { data: newUnit } = await adminClient
        .from("units")
        .insert({
          unit_code: `UNIT-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
          building_id: buildingId,
          unit_no: input.requestedUnitNo,
          status: "active",
        })
        .select("id")
        .single();
      unitId = (newUnit?.id as string | undefined) ?? null;
    }
  }

  // Create Homeowner master record & link to Unit
  const { data: homeowner, error: ownerErr } = await adminClient
    .from("homeowners")
    .insert({
      homeowner_code: `OWN-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      first_name: input.firstName,
      last_name: input.lastName,
      email: normalizedEmail,
      mobile_number: input.mobileNumber || null,
      status: "active",
    })
    .select("id")
    .single();

  if (ownerErr || !homeowner) {
    throw new ServiceError("Unable to create homeowner profile record.", 500);
  }

  if (unitId) {
    await adminClient
      .from("unit_owners")
      .update({ is_current: false, ownership_end_date: now.slice(0, 10) })
      .eq("unit_id", unitId)
      .eq("is_current", true);

    await adminClient.from("unit_owners").insert({
      unit_id: unitId,
      homeowner_id: homeowner.id,
      ownership_start_date: now.slice(0, 10),
      is_current: true,
    });
  }

  // Create approved profile with onboarding_completed = false so user goes straight to Setup Information
  await adminClient.from("profiles").upsert({
    id: created.user.id,
    email: normalizedEmail,
    full_name: fullName,
    role: "homeowner",
    is_active: true,
    approval_status: "approved",
    onboarding_completed: false,
    homeowner_id: homeowner.id,
    requested_building_no: input.requestedBuildingNo,
    requested_unit_no: input.requestedUnitNo,
    approved_at: now,
  });

  // Automatically sign the homeowner in on the cookie-backed server client
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: input.password,
  });

  return {
    id: created.user.id,
    email: normalizedEmail,
    homeownerId: homeowner.id as string,
    approvalStatus: "approved",
    onboardingCompleted: false,
  };
}

export async function listHomeownerRegistrations(): Promise<
  HomeownerRegistrationRecord[]
> {
  if (isPreviewModeActive()) {
    return [...getPreviewStore().homeownerRegistrations];
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("role", "homeowner")
    .order("created_at", { ascending: false });

  if (error) {
    throw new ServiceError("Unable to load homeowner registrations.", 500);
  }

  return (data ?? []).map((p) => {
    const parts = String(p.full_name ?? "").split(" ");
    return {
      id: p.id as string,
      email: p.email as string,
      full_name: p.full_name as string,
      first_name: parts[0] ?? "",
      last_name: parts.slice(1).join(" ") || parts[0] || "",
      mobile_number: null,
      requested_building_no: (p.requested_building_no as string | null) ?? "—",
      requested_unit_no: (p.requested_unit_no as string | null) ?? "—",
      approval_status: (p.approval_status as "pending" | "approved" | "rejected") ?? "pending",
      homeowner_id: (p.homeowner_id as string | null) ?? null,
      reviewed_by: null,
      reviewed_at: (p.approved_at as string | null) ?? null,
      created_at: p.created_at as string,
    };
  });
}

export async function reviewHomeownerRegistration(
  registrationId: string,
  input: ReviewRegistrationInput,
  actorEmail: string,
): Promise<HomeownerRegistrationRecord> {
  const now = new Date().toISOString();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const reg = store.homeownerRegistrations.find((r) => r.id === registrationId);
    if (!reg) {
      throw new ServiceError("Registration request not found.", 404);
    }

    if (input.action === "reject") {
      reg.approval_status = "rejected";
      reg.reviewed_by = actorEmail;
      reg.reviewed_at = now;
      const acct = store.staffAccounts.find((a) => a.id === registrationId);
      if (acct) acct.approval_status = "rejected";

      store.auditLogs.unshift({
        id: crypto.randomUUID(),
        actor_email: actorEmail,
        action: "Homeowner Registration Rejected",
        entity_type: "registration",
        entity_id: reg.id,
        reason: input.reason || "Rejected by administrator",
        created_at: now,
      });

      return { ...reg };
    }

    // Approve: create Homeowner master record and link unit if provided
    let homeownerId = reg.homeowner_id;
    if (!homeownerId) {
      const homeowner = await createHomeowner({
        firstName: reg.first_name,
        lastName: reg.last_name,
        mobileNumber: reg.mobile_number ?? "",
        email: reg.email,
      });
      homeownerId = homeowner.id;
    }

    if (input.unitId) {
      await assignUnitOwner({
        unitId: input.unitId,
        homeownerId,
      });
    }

    reg.approval_status = "approved";
    reg.homeowner_id = homeownerId;
    reg.reviewed_by = actorEmail;
    reg.reviewed_at = now;

    const acct = store.staffAccounts.find((a) => a.id === registrationId);
    if (acct) {
      acct.approval_status = "approved";
      acct.homeowner_id = homeownerId;
    }

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Homeowner Registration Approved",
      entity_type: "registration",
      entity_id: reg.id,
      reason: input.unitId
        ? `Approved and assigned unit ${input.unitId}`
        : "Approved by administrator",
      created_at: now,
    });

    return { ...reg };
  }

  const supabase = await createServerSupabaseClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", registrationId)
    .eq("role", "homeowner")
    .maybeSingle();

  if (!profile) {
    throw new ServiceError("Registration request not found.", 404);
  }

  if (input.action === "reject") {
    await supabase
      .from("profiles")
      .update({ approval_status: "rejected", approved_at: now })
      .eq("id", registrationId);

    return {
      id: registrationId,
      email: profile.email as string,
      full_name: profile.full_name as string,
      first_name: String(profile.full_name).split(" ")[0] ?? "",
      last_name: String(profile.full_name).split(" ").slice(1).join(" ") || "",
      mobile_number: null,
      requested_building_no: (profile.requested_building_no as string | null) ?? "—",
      requested_unit_no: (profile.requested_unit_no as string | null) ?? "—",
      approval_status: "rejected",
      homeowner_id: (profile.homeowner_id as string | null) ?? null,
      reviewed_by: actorEmail,
      reviewed_at: now,
      created_at: profile.created_at as string,
    };
  }

  let homeownerId = (profile.homeowner_id as string | null) ?? null;
  if (!homeownerId) {
    const parts = String(profile.full_name).trim().split(/\s+/);
    const homeowner = await createHomeowner({
      firstName: parts[0] ?? "Homeowner",
      lastName: parts.slice(1).join(" ") || "Account",
      email: profile.email as string,
    });
    homeownerId = homeowner.id;
  }

  if (input.unitId) {
    await assignUnitOwner({ unitId: input.unitId, homeownerId });
  }

  await supabase
    .from("profiles")
    .update({
      approval_status: "approved",
      homeowner_id: homeownerId,
      approved_at: now,
    })
    .eq("id", registrationId);

  return {
    id: registrationId,
    email: profile.email as string,
    full_name: profile.full_name as string,
    first_name: String(profile.full_name).split(" ")[0] ?? "",
    last_name: String(profile.full_name).split(" ").slice(1).join(" ") || "",
    mobile_number: null,
    requested_building_no: (profile.requested_building_no as string | null) ?? "—",
    requested_unit_no: (profile.requested_unit_no as string | null) ?? "—",
    approval_status: "approved",
    homeowner_id: homeownerId,
    reviewed_by: actorEmail,
    reviewed_at: now,
    created_at: profile.created_at as string,
  };
}
