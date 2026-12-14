import { connection } from "next/server";
import {
  AccountsHub,
  type AccountSummaryRow,
} from "@/features/accounts/accounts-hub";
import { isSetupPreviewAllowed, requirePermission } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listResidents } from "@/services/resident.service";

export default async function AccountsPage() {
  await connection();
  await requirePermission("registrations:manage");

  const residents = await listResidents();

  let accounts: AccountSummaryRow[] = [];
  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    accounts = getPreviewStore().staffAccounts.map((a) => ({
      id: a.id,
      full_name: a.full_name,
      email: a.email,
      role: a.role,
      is_active: a.is_active,
      email_verified_at: a.email_verified_at ?? a.created_at,
      property_verification_status:
        a.property_verification_status ?? "not_verified",
      requested_building_no: a.requested_building_no ?? null,
      requested_unit_no: a.requested_unit_no ?? null,
      created_at: a.created_at,
    }));
  } else {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("profiles")
      .select(
        "id, full_name, email, role, is_active, email_verified_at, property_verification_status, requested_building_no, requested_unit_no, created_at",
      )
      .order("created_at", { ascending: false });
    accounts = (data ?? []) as AccountSummaryRow[];
  }

  return (
    <AccountsHub initialAccounts={accounts} initialResidents={residents} />
  );
}
