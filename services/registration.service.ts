import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewHomeownerRegistrationRow,
} from "@/lib/dev-preview-store";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  assignUnitOwner,
  createHomeowner,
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
): Promise<{ id: string; email: string; approvalStatus: "pending" }> {
  const fullName = `${input.firstName} ${input.lastName}`.trim();
  const now = new Date().toISOString();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const exists = store.homeownerRegistrations.some(
      (r) => r.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (exists) {
      throw new ServiceError(
        "An account with this email address already exists.",
        409,
      );
    }

    const id = crypto.randomUUID();
    store.homeownerRegistrations.unshift({
      id,
      email: input.email.toLowerCase(),
      full_name: fullName,
      first_name: input.firstName,
      last_name: input.lastName,
      mobile_number: input.mobileNumber || null,
      requested_building_no: input.requestedBuildingNo,
      requested_unit_no: input.requestedUnitNo,
      approval_status: "pending",
      homeowner_id: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: now,
    });

    store.staffAccounts.push({
      id,
      email: input.email.toLowerCase(),
      full_name: fullName,
      role: "homeowner",
      is_active: true,
      approval_status: "pending",
      homeowner_id: null,
      requested_building_no: input.requestedBuildingNo,
      requested_unit_no: input.requestedUnitNo,
      created_at: now,
    });

    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: input.email.toLowerCase(),
      action: "Homeowner Registration Submitted",
      entity_type: "registration",
      entity_id: id,
      reason: `Requested Building ${input.requestedBuildingNo}, Unit ${input.requestedUnitNo}`,
      created_at: now,
    });

    return { id, email: input.email.toLowerCase(), approvalStatus: "pending" };
  }

  const supabase = await createServerSupabaseClient();
  const { appUrl } = getPublicEnv();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${appUrl.replace(/\/$/, "")}/login`,
      data: {
        full_name: fullName,
        role: "homeowner",
        requested_building_no: input.requestedBuildingNo,
        requested_unit_no: input.requestedUnitNo,
      },
    },
  });

  if (error || !data.user) {
    throw new ServiceError(
      error?.message ?? "Unable to create homeowner account.",
      400,
    );
  }

  await supabase.from("profiles").upsert({
    id: data.user.id,
    email: input.email.toLowerCase(),
    full_name: fullName,
    role: "homeowner",
    is_active: true,
    approval_status: "pending",
    requested_building_no: input.requestedBuildingNo,
    requested_unit_no: input.requestedUnitNo,
  });

  return {
    id: data.user.id,
    email: input.email.toLowerCase(),
    approvalStatus: "pending",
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
