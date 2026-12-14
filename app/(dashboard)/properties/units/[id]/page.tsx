import { notFound } from "next/navigation";
import { connection } from "next/server";
import { UnitDetailsClient } from "@/features/properties/unit-details-client";
import { requirePermission } from "@/lib/auth";
import { getUnitDetails, listBuildings } from "@/services/property.service";

export default async function UnitDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  await requirePermission("properties:manage");
  const { id } = await params;

  const [details, buildings] = await Promise.all([
    getUnitDetails(id),
    listBuildings({ status: "active" }),
  ]);
  if (!details) {
    notFound();
  }

  return <UnitDetailsClient details={details} buildings={buildings} />;
}
