import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { hasPermission, type Permission } from "@/lib/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ProfileRow } from "@/types/database";

export interface AuthenticatedContext {
  profile: ProfileRow;
  isPreviewMode: boolean;
}

const PREVIEW_ADMIN_PROFILE: ProfileRow = {
  id: "00000000-0000-0000-0000-000000000000",
  email: "admin.preview@local.test",
  full_name: "Administrator (Setup Preview)",
  role: "admin",
  is_active: true,
  approval_status: "approved",
  onboarding_completed: true,
  homeowner_id: null,
  created_at: new Date(0).toISOString(),
  updated_at: new Date(0).toISOString(),
};

export const PREVIEW_HOMEOWNER_ID = "11111111-1111-4111-8111-111111111111";

const PREVIEW_HOMEOWNER_PROFILE: ProfileRow = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "homeowner.preview@local.test",
  full_name: "Juan Dela Cruz (Homeowner Preview)",
  role: "homeowner",
  is_active: true,
  approval_status: "approved",
  onboarding_completed: true,
  homeowner_id: PREVIEW_HOMEOWNER_ID,
  created_at: new Date(0).toISOString(),
  updated_at: new Date(0).toISOString(),
};

export function isSetupPreviewAllowed(): boolean {
  return process.env.NODE_ENV !== "production" && !isSupabaseConfigured();
}

export async function getCurrentSessionProfile(): Promise<AuthenticatedContext | null> {
  if (!isSupabaseConfigured()) {
    if (isSetupPreviewAllowed()) {
      try {
        const cookieStore = await cookies();
        const previewRole = cookieStore.get("preview_role")?.value;
        if (previewRole === "homeowner") {
          return { profile: PREVIEW_HOMEOWNER_PROFILE, isPreviewMode: true };
        }
      } catch {
        // Fallback when cookies() is unavailable (e.g. unit tests)
      }
      return { profile: PREVIEW_ADMIN_PROFILE, isPreviewMode: true };
    }
    return null;
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle<ProfileRow>();

  if (profileError || !profile) {
    return null;
  }

  return { profile, isPreviewMode: false };
}

export async function requireAuthenticatedContext(): Promise<AuthenticatedContext> {
  const context = await getCurrentSessionProfile();
  if (!context) {
    redirect("/login");
  }
  if (
    context.profile.role === "homeowner" &&
    context.profile.approval_status !== "approved"
  ) {
    redirect("/pending-approval");
  }
  return context;
}

export async function requirePermission(
  permission: Permission,
): Promise<AuthenticatedContext> {
  const context = await requireAuthenticatedContext();
  if (!hasPermission(context.profile.role, permission)) {
    if (context.profile.role === "homeowner") {
      redirect(
        context.profile.onboarding_completed === false
          ? "/homeowner/setup"
          : "/homeowner/dashboard",
      );
    }
    if (context.profile.role === "staff") {
      redirect("/check-in");
    }
    redirect("/dashboard?error=access_not_allowed");
  }
  return context;
}

export async function requireHomeownerForSetup(): Promise<AuthenticatedContext> {
  const context = await requireAuthenticatedContext();
  if (context.profile.role !== "homeowner" && !context.isPreviewMode) {
    redirect(context.profile.role === "staff" ? "/check-in" : "/dashboard");
  }
  if (context.profile.role !== "homeowner" && context.isPreviewMode) {
    return { profile: PREVIEW_HOMEOWNER_PROFILE, isPreviewMode: true };
  }
  return context;
}

export async function requireApprovedHomeowner(): Promise<AuthenticatedContext> {
  const context = await requireHomeownerForSetup();
  if (
    context.profile.role === "homeowner" &&
    context.profile.onboarding_completed === false
  ) {
    redirect("/homeowner/setup");
  }
  return context;
}
