import { notFound } from "next/navigation";
import { ResidentProfileView } from "@/features/residents/resident-profile-view";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getResidentProfile } from "@/services/resident.service";

export default async function ResidentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile: authProfile } = await requirePermission("residents:read_basic");
  const { id } = await params;

  const detail = await getResidentProfile(id);
  if (!detail) {
    notFound();
  }

  return (
    <ResidentProfileView
      profile={detail}
      canManageQr={hasPermission(authProfile.role, "qr:manage_resident")}
    />
  );
}
