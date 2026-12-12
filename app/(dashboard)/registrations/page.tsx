import { RegistrationsManager } from "@/features/registrations/registrations-manager";
import { requirePermission } from "@/lib/auth";
import { listHomeownerInvitations } from "@/services/invitation.service";
import { listUnits } from "@/services/property.service";
import { listHomeownerRegistrations } from "@/services/registration.service";

export default async function RegistrationsPage() {
  await requirePermission("registrations:manage");

  const [registrations, invitations, units] = await Promise.all([
    listHomeownerRegistrations(),
    listHomeownerInvitations(),
    listUnits(),
  ]);

  return (
    <RegistrationsManager
      initialRegistrations={registrations}
      initialInvitations={invitations}
      units={units}
    />
  );
}
