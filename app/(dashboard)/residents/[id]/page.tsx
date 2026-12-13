import { notFound } from "next/navigation";
import { ResidentProfileView } from "@/features/residents/resident-profile-view";
import { requirePermission } from "@/lib/auth";
import { getResidentProfile } from "@/services/resident.service";

export default async function ResidentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("residents:read_basic");
  const { id } = await params;

  const detail = await getResidentProfile(id);
  if (!detail) {
    notFound();
  }

  return <ResidentProfileView profile={detail} />;
}
