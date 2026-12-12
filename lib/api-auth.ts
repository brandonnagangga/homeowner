import { NextResponse } from "next/server";
import { getCurrentSessionProfile, type AuthenticatedContext } from "@/lib/auth";
import { hasPermission, type Permission } from "@/lib/permissions";

export type ApiAuthResult =
  | { ok: true; context: AuthenticatedContext }
  | { ok: false; response: NextResponse };

export async function requireApiPermission(
  permission: Permission,
): Promise<ApiAuthResult> {
  const context = await getCurrentSessionProfile();
  if (!context) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sign in to access this resource." },
        { status: 401 },
      ),
    };
  }

  if (!hasPermission(context.profile.role, permission)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Access not allowed." },
        { status: 403 },
      ),
    };
  }

  return { ok: true, context };
}
