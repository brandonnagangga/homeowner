import { connection } from "next/server";
import {
  AccountsHub,
  type AccountSummaryRow,
} from "@/features/accounts/accounts-hub";
import { isSetupPreviewAllowed, requirePermission } from "@/lib/auth";
import { getPreviewStore } from "@/lib/dev-preview-store";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listHomeownerInvitations } from "@/services/invitation.service";
import { listBuildings, listUnits } from "@/services/property.service";
import { listResidents } from "@/services/resident.service";

export default async function AccountsPage() {
  await connection();
  await requirePermission("registrations:manage");

  const [invitations, residents, buildings, units] = await Promise.all([
    listHomeownerInvitations(),
    listResidents(),
    listBuildings(),
    listUnits(),
  ]);

  let accounts: AccountSummaryRow[] = [];
  if (!isSupabaseConfigured() && isSetupPreviewAllowed()) {
    accounts = getPreviewStore().staffAccounts.map((a) => ({
      id: a.id,
      full_name: a.full_name,
      email: a.email,
      role: a.role,
      is_active: a.is_active,
    }));
  } else {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, is_active")
      .order("created_at", { ascending: false });
    accounts = (data ?? []) as AccountSummaryRow[];
  }

  return (
    <AccountsHub
      initialInvitations={invitations}
      initialAccounts={accounts}
      initialResidents={residents}
      buildings={buildings}
      units={units}
    />
  );
}
