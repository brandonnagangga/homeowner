import crypto from "node:crypto";
import { isSetupPreviewAllowed } from "@/lib/auth";
import {
  getPreviewStore,
  type PreviewHomeownerInvitationRow,
} from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  assignUnitOwner,
  createHomeowner,
  ServiceError,
} from "@/services/property.service";

export type InvitationRecord = PreviewHomeownerInvitationRow;

function isPreviewModeActive(): boolean {
  return !isSupabaseConfigured() && isSetupPreviewAllowed();
}

function generateInvitationCode(): string {
  const partA = crypto.randomBytes(2).toString("hex").toUpperCase();
  const partB = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `HOA-${partA}-${partB}`;
}

export async function listHomeownerInvitations(): Promise<InvitationRecord[]> {
  if (isPreviewModeActive()) {
    return [...getPreviewStore().homeownerInvitations];
  }
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("homeowner_invitations")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new ServiceError("Unable to load invitation codes.", 500);
  return (data ?? []) as InvitationRecord[];
}

export async function createHomeownerInvitation(params: {
  firstName: string;
  lastName: string;
  buildingNo: string;
  unitNo: string;
  unitId?: string;
  expiresInDays?: number;
  actorEmail: string;
}): Promise<InvitationRecord> {
  const {
    firstName,
    lastName,
    buildingNo,
    unitNo,
    unitId,
    expiresInDays = 7,
    actorEmail,
  } = params;
  const fullName = `${firstName} ${lastName}`.trim();
  const code = generateInvitationCode();
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + expiresInDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  const homeowner = await createHomeowner({ firstName, lastName });
  if (unitId) {
    await assignUnitOwner({ unitId, homeownerId: homeowner.id });
  }

  const row: InvitationRecord = {
    id: crypto.randomUUID(),
    invitation_code: code,
    homeowner_id: homeowner.id,
    unit_id: unitId ?? null,
    homeowner_full_name: fullName,
    building_no: buildingNo,
    unit_no: unitNo,
    expires_at: expiresAt,
    used_at: null,
    used_by_email: null,
    status: "active",
    created_by: actorEmail,
    created_at: now.toISOString(),
  };

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    store.homeownerInvitations.unshift(row);
    store.auditLogs.unshift({
      id: crypto.randomUUID(),
      actor_email: actorEmail,
      action: "Invitation Code Created",
      entity_type: "homeowner_invitation",
      entity_id: code,
      reason: `Issued for ${fullName} (Building ${buildingNo}, Unit ${unitNo})`,
      created_at: now.toISOString(),
    });
    return row;
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("homeowner_invitations").insert({
    id: row.id,
    invitation_code: code,
    homeowner_id: homeowner.id,
    unit_id: unitId ?? null,
    homeowner_full_name: fullName,
    building_no: buildingNo,
    unit_no: unitNo,
    expires_at: expiresAt,
    status: "active",
  });
  if (error) {
    throw new ServiceError("Unable to create invitation code.", 500);
  }
  return row;
}

export async function verifyInvitationCode(rawCode: string): Promise<{
  id: string;
  invitationCode: string;
  homeownerFullName: string;
  buildingNo: string;
  unitNo: string;
  homeownerId: string | null;
  unitId: string | null;
}> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    throw new ServiceError("Enter a valid invitation code.", 400);
  }

  const nowMs = Date.now();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const inv = store.homeownerInvitations.find(
      (i) => i.invitation_code.toUpperCase() === code,
    );
    if (!inv) {
      throw new ServiceError("Invalid invitation code.", 404);
    }
    if (inv.status === "used" || inv.used_at) {
      throw new ServiceError("This invitation code has already been used.", 409);
    }
    if (inv.status === "revoked") {
      throw new ServiceError("This invitation code is no longer valid.", 403);
    }
    if (new Date(inv.expires_at).getTime() < nowMs) {
      inv.status = "expired";
      throw new ServiceError("This invitation code has expired.", 403);
    }
    return {
      id: inv.id,
      invitationCode: inv.invitation_code,
      homeownerFullName: inv.homeowner_full_name,
      buildingNo: inv.building_no,
      unitNo: inv.unit_no,
      homeownerId: inv.homeowner_id,
      unitId: inv.unit_id,
    };
  }

  const adminClient = createAdminSupabaseClient();
  const { data: inv } = await adminClient
    .from("homeowner_invitations")
    .select("*")
    .eq("invitation_code", code)
    .maybeSingle<InvitationRecord>();

  if (!inv) throw new ServiceError("Invalid invitation code.", 404);
  if (inv.status === "used" || inv.used_at) {
    throw new ServiceError("This invitation code has already been used.", 409);
  }
  if (inv.status === "revoked") {
    throw new ServiceError("This invitation code is no longer valid.", 403);
  }
  if (new Date(inv.expires_at).getTime() < nowMs) {
    throw new ServiceError("This invitation code has expired.", 403);
  }

  return {
    id: inv.id,
    invitationCode: inv.invitation_code,
    homeownerFullName: inv.homeowner_full_name,
    buildingNo: inv.building_no,
    unitNo: inv.unit_no,
    homeownerId: inv.homeowner_id,
    unitId: inv.unit_id,
  };
}

export async function consumeInvitationCode(
  rawCode: string,
  email: string,
): Promise<void> {
  const code = rawCode.trim().toUpperCase();
  const now = new Date().toISOString();

  if (isPreviewModeActive()) {
    const store = getPreviewStore();
    const inv = store.homeownerInvitations.find(
      (i) => i.invitation_code.toUpperCase() === code,
    );
    if (inv) {
      inv.status = "used";
      inv.used_at = now;
      inv.used_by_email = email.toLowerCase();
    }
    return;
  }

  const adminClient = createAdminSupabaseClient();
  const { data: updated, error } = await adminClient
    .from("homeowner_invitations")
    .update({ status: "used", used_at: now, used_by_email: email.toLowerCase() })
    .eq("invitation_code", code)
    .eq("status", "active")
    .is("used_at", null)
    .select("id")
    .maybeSingle();

  if (error || !updated) {
    throw new ServiceError(
      "This invitation code has already been used or is no longer active.",
      409,
    );
  }
}
